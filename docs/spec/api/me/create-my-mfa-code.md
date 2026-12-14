# MFA を有効にするための確認コードの送信（本人）

## 概要

ログインしている本人が MFA を有効にする前に、登録されたメールアドレスに確認コードを送る API です。続けて [MFA の切り替え](update-my-mfa.md)でコードを入力します。
呼び直すと確認コードを送り直します（前のコードは使えなくなります）。
[個人設定](../../feature/personal-settings.md)のセキュリティで使います。設定 `MFA_REQUIRED=false` のときだけ使えます。

## メソッド・パス

`POST /me/mfa-codes`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 必要（`Authorization: Bearer <セッショントークン>`） |
| ロール | admin、normal |
| リソース単位の制限 | 本人のデータのみ。セッションのユーザーを対象にし、ユーザー ID は受け取らない |

- 送り先は登録されたメールアドレスだけ（リクエストで送り先を受け取らない）。

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| Authorization | ○ | `Bearer <セッショントークン>` |
| X-Client-IP | － | クライアントの IP アドレス（[ログイン](../auth/create-session.md)と同じ） |
| X-Client-User-Agent | － | クライアントの User-Agent（[ログイン](../auth/create-session.md)と同じ） |

### パスパラメータ

なし

### クエリパラメータ

なし

### ボディ

なし

## レスポンス

ステータス: 200

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| codeExpiresAt | string | 確認コードの有効期限（10 分後。ただしチャレンジの期限を超えない） |
| remainingResends | integer | 残りの再送の回数（0〜3） |

```json
{
  "codeExpiresAt": "2026-12-10T09:10:00Z",
  "remainingResends": 3
}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| MFA_SETTING_LOCKED | 409 | 設定 `MFA_REQUIRED=true` のため切り替えられない |
| CONFLICT | 409 | すでに MFA を有効にしている |
| MFA_RESEND_LIMIT_EXCEEDED | 429 | 同じチャレンジでの再送が 3 回に達した。画面は時間をおいてやり直すよう案内する |
| RATE_LIMITED | 429 | 前回の送信から 60 秒たっていない、または同じ IP アドレスから 15 分で 20 回を超えた。`Retry-After` ヘッダーを付ける |

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| rate{IP アドレスの回数制限を超えている}
    rate -->|はい| e429a[429 RATE_LIMITED]
    rate -->|いいえ| lock{"設定 MFA_REQUIRED が true"}
    lock -->|はい| e409a[409 MFA_SETTING_LOCKED]
    lock -->|いいえ| enabled{すでに MFA を有効にしている}
    enabled -->|はい| e409b[409 CONFLICT]
    enabled -->|いいえ| find["今のセッションの使える enable_mfa のチャレンジを<br/>mfa_challenges で探す"]
    find --> exists{チャレンジがある}
    exists -->|はい| limit{再送が 3 回に達している}
    limit -->|はい| e429b[429 MFA_RESEND_LIMIT_EXCEEDED]
    limit -->|いいえ| interval{前回の送信から 60 秒たっている}
    interval -->|いいえ| e429c[429 RATE_LIMITED]
    interval -->|はい| resend["新しいコードで code_hmac・code_expires_at・last_sent_at を上書きし<br/>resend_count を 1 増やす"]
    exists -->|いいえ| create["使っていない enable_mfa のチャレンジを無効にし<br/>新しいチャレンジを作る（期限 10 分）"]
    resend --> send[登録されたメールアドレスに確認コードを送る]
    create --> send
    send --> ok["200 codeExpiresAt・remainingResends"]
```

1. セッションを確かめる。IP アドレスごとの回数制限を確かめ、超えていれば 429（`RATE_LIMITED`）を返す。
2. 設定 `MFA_REQUIRED=true` なら 409（`MFA_SETTING_LOCKED`）、すでに `is_mfa_enabled = true` なら 409（`CONFLICT`）を返す。
3. 今のセッションの、使える `enable_mfa` のチャレンジを [mfa_challenges](../../db/tables/mfa_challenges.md) で探す。
   - ある場合: 再送として扱う。再送が 3 回に達していれば 429（`MFA_RESEND_LIMIT_EXCEEDED`）、前回の送信から 60 秒たっていなければ 429（`RATE_LIMITED`）を返す。送れるときは、新しいコードで `code_hmac`・`code_expires_at`・`last_sent_at` を上書きし、`resend_count` を 1 増やす。
   - ない場合: そのユーザーの使っていない `enable_mfa` のチャレンジを無効にし、新しいチャレンジ（`session_id` = 今のセッション、期限 10 分）を作る。
4. 登録されたメールアドレスに確認コードを送る。
5. 200 で `codeExpiresAt`・`remainingResends` を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み）、[mfa_challenges](../../db/tables/mfa_challenges.md)（作成・更新）

- 送信は監査ログに記録しない（有効化の成功・失敗を記録するため）。

## 関連

- 機能: [個人設定](../../feature/personal-settings.md#mfa-の有効無効)
- 画面: [セキュリティ](../../screen/settings-security.md)
- API: [MFA の切り替え](update-my-mfa.md)
