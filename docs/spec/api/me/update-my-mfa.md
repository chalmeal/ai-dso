# MFA の切り替え（本人）

## 概要

ログインしている本人が MFA を有効・無効にする API です。有効にするときは確認コードを、無効にするときは現在のパスワードを求めます。
[個人設定](../../feature/personal-settings.md)のセキュリティで使います。設定 `MFA_REQUIRED=false` のときだけ使えます。

## メソッド・パス

`PUT /me/mfa`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 必要（`Authorization: Bearer <セッショントークン>`） |
| ロール | admin、normal |
| リソース単位の制限 | 本人のデータのみ。セッションのユーザーを対象にし、ユーザー ID は受け取らない |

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

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| enabled | boolean | ○ | | `true`: 有効にする、`false`: 無効にする |
| code | string | △ | 半角数字 6 桁。`enabled = true` のとき必須、`false` のときは指定不可 | [確認コードの送信](create-my-mfa-code.md)で送った確認コード |
| currentPassword | string | △ | 1〜128 文字。`enabled = false` のとき必須、`true` のときは指定不可 | 現在のパスワード（本人の確認） |

```json
{
  "enabled": true,
  "code": "123456"
}
```

```json
{
  "enabled": false,
  "currentPassword": "<current-password>"
}
```

## レスポンス

ステータス: 200

[ログイン中のユーザーの取得](get-me.md)と同じ形。

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| MFA_SETTING_LOCKED | 409 | 設定 `MFA_REQUIRED=true` のため切り替えられない |
| CONFLICT | 409 | すでに指定した状態になっている（有効なのに有効にする、など） |
| MFA_CODE_INVALID | 400 | 確認コードが違う・期限切れ（区別しない）、または使えるチャレンジがない。`details` に残りの試行回数 `remainingAttempts` を入れる（チャレンジがないときは 0） |
| CURRENT_PASSWORD_INCORRECT | 400 | 現在のパスワードが違う |
| RATE_LIMITED | 429 | 現在のパスワードの誤りが、ユーザーごとに 15 分で 5 回を超えた（[パスワードの変更](update-my-password.md)の誤りと合わせて数える）。`Retry-After` ヘッダーを付ける |

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| valid{入力の形式が正しい}
    valid -->|いいえ| e400a[400 VALIDATION_ERROR]
    valid -->|はい| lock{"設定 MFA_REQUIRED が true"}
    lock -->|はい| e409a[409 MFA_SETTING_LOCKED]
    lock -->|いいえ| same{今の状態と同じ}
    same -->|はい| e409b[409 CONFLICT]
    same -->|いいえ| which{有効にする・無効にする}
    which -->|有効にする| ch{"今のセッションの使える enable_mfa のチャレンジがあり<br/>確認コードが正しく、期限内"}
    ch -->|いいえ| fail1["failed_attempt_count を 1 増やし（5 回で無効）<br/>監査ログ mfa_enable（failure）を記録する"]
    fail1 --> e400b[400 MFA_CODE_INVALID]
    ch -->|はい| tx1["同じトランザクションで<br/>チャレンジの used_at を入れ<br/>users.is_mfa_enabled を true にし<br/>監査ログ mfa_enable（success）を記録する"]
    tx1 --> ok1[200 本人の情報]
    which -->|無効にする| rate{"現在のパスワードの誤りが<br/>15 分で 5 回を超えている"}
    rate -->|はい| e429[429 RATE_LIMITED]
    rate -->|いいえ| pw{現在のパスワードが正しい}
    pw -->|いいえ| fail2["誤りの回数を数え<br/>監査ログ mfa_disable（failure）を記録する"]
    fail2 --> e400c[400 CURRENT_PASSWORD_INCORRECT]
    pw -->|はい| tx2["同じトランザクションで<br/>users.is_mfa_enabled を false にし<br/>監査ログ mfa_disable（success）を記録する"]
    tx2 --> ok2[200 本人の情報]
```

1. セッションを確かめる。
2. 入力の形式（`enabled` と、`code` または `currentPassword`）を確かめる。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. 設定 `MFA_REQUIRED=true` なら 409（`MFA_SETTING_LOCKED`）を返す。今の状態と同じなら 409（`CONFLICT`）を返す。
4. 有効にする場合:
   - 今のセッションの使える `enable_mfa` のチャレンジを [mfa_challenges](../../db/tables/mfa_challenges.md) で探し、確認コードを検証する（一定時間で比較、`code_expires_at` を確認）。
   - チャレンジがない、またはコードが違う・期限切れなら、`failed_attempt_count` を 1 増やし（5 回で無効。チャレンジがないときは増やさない）、監査ログに `mfa_enable`（`failure`）を記録して 400（`MFA_CODE_INVALID`）を返す。
   - 成功したら、同じトランザクションでチャレンジの `used_at` を入れ、[users](../../db/tables/users.md).is_mfa_enabled を `true` にし、監査ログに `mfa_enable`（`success`）を記録する。
5. 無効にする場合:
   - ユーザーごとの回数制限を確かめ、超えていれば 429（`RATE_LIMITED`）を返す。
   - 現在のパスワードを検証する。違えば誤りの回数を数え、監査ログに `mfa_disable`（`failure`）を記録して 400（`CURRENT_PASSWORD_INCORRECT`）を返す。
   - 成功したら、同じトランザクションで `is_mfa_enabled` を `false` にし、監査ログに `mfa_disable`（`success`）を記録する。
6. 200 で本人の情報（[GET /me](get-me.md) と同じ形）を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み・更新）、[mfa_challenges](../../db/tables/mfa_challenges.md)（読み・更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [個人設定](../../feature/personal-settings.md#mfa-の有効無効)、[認証](../../feature/authentication.md#多要素認証mfa)
- 画面: [セキュリティ](../../screen/settings-security.md)
- API: [確認コードの送信](create-my-mfa-code.md)
