# 確認コードの再送

## 概要

ログインの途中で、確認コードをメールで送り直す API です。前のコードは使えなくなります。
[認証](../../feature/authentication.md)の機能の多要素認証で使います。

## メソッド・パス

`POST /mfa-codes`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 不要（ログインの途中で、まだセッションがないため）。代わりに、[ログイン](create-session.md)で受け取った仮トークンが必要 |
| ロール | なし |
| リソース単位の制限 | 仮トークンのチャレンジのユーザーだけを対象にする。送り先は登録されたメールアドレスだけ（リクエストで送り先を受け取らない） |

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| X-Client-IP | － | クライアントの IP アドレス（[ログイン](create-session.md)と同じ） |

### パスパラメータ

なし

### クエリパラメータ

なし

### ボディ

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| challengeToken | string | ○ | 1〜128 文字 | 仮トークン。web が `__Host-mfa` Cookie から読んで送る |

```json
{
  "challengeToken": "<token>"
}
```

## レスポンス

ステータス: 200

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| codeExpiresAt | string | 新しい確認コードの有効期限（10 分後。ただし仮トークンの期限を超えない） |
| remainingResends | integer | 残りの再送の回数（0〜2） |

```json
{
  "codeExpiresAt": "2026-12-10T09:10:00Z",
  "remainingResends": 2
}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| MFA_CHALLENGE_INVALID | 401 | 仮トークンがない・期限切れ・使用済み・失敗回数の上限に達した |
| MFA_RESEND_LIMIT_EXCEEDED | 429 | 再送が 3 回に達した。画面はログインからやり直すよう案内する |
| RATE_LIMITED | 429 | 前回の送信から 60 秒たっていない、または同じ IP アドレスから 15 分で 20 回を超えた。`Retry-After` ヘッダーを付ける |

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> rate{IP アドレスの回数制限<br/>（15 分で 20 回）を超えている}
    rate -->|はい| e429a[429 RATE_LIMITED]
    rate -->|いいえ| valid{入力（必須・長さ）が正しい}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| find[仮トークンのハッシュで<br/>mfa_challenges を探す]
    find --> usable{チャレンジが使え、<br/>ユーザーの状態が active}
    usable -->|いいえ| e401[401 MFA_CHALLENGE_INVALID]
    usable -->|はい| count{resend_count が 3}
    count -->|はい| e429b[429 MFA_RESEND_LIMIT_EXCEEDED]
    count -->|いいえ| wait{last_sent_at から<br/>60 秒たっていない}
    wait -->|はい| e429c[429 RATE_LIMITED]
    wait -->|いいえ| upd[新しい確認コードを作り、code_hmac・<br/>code_expires_at・last_sent_at を上書きし、<br/>resend_count を 1 増やす]
    upd --> send[登録されたメールアドレスに<br/>確認コードを送る]
    send --> ok["200 codeExpiresAt・remainingResends"]
```

1. IP アドレスごとの回数制限を確かめる。
2. 入力（必須・長さ）を確かめる。
3. 仮トークンのハッシュで [mfa_challenges](../../db/tables/mfa_challenges.md) を探し、使えるか確かめる（[確認コードの検証](create-mfa-verification.md)と同じ）。使えなければ 401（`MFA_CHALLENGE_INVALID`）を返す。
4. `resend_count` が 3 なら 429（`MFA_RESEND_LIMIT_EXCEEDED`）、`last_sent_at` から 60 秒たっていなければ 429（`RATE_LIMITED`）を返す。
5. 新しい確認コードを作り、`code_hmac`・`code_expires_at`・`last_sent_at` を上書きし、`resend_count` を 1 増やす。
6. 登録されたメールアドレスに確認コードを送る。

読み書きするテーブル: [mfa_challenges](../../db/tables/mfa_challenges.md)（読み・更新）、[users](../../db/tables/users.md)（読み）

- 再送は監査ログに記録しない（確認コードの検証の成功・失敗を記録するため）。

## 関連

- 機能: [認証](../../feature/authentication.md#多要素認証mfa)
- 画面: [多要素認証](../../screen/login-mfa.md)
- API: [確認コードの検証](create-mfa-verification.md)
