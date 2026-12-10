# 確認コードの検証

## 概要

ログインの途中で、メールで送った 6 桁の確認コードを検証する API です。正しければセッションを作ってセッショントークンを返します。
[認証](../../feature/authentication.md)の機能の多要素認証で使います。

## メソッド・パス

`POST /mfa-verifications`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 不要（ログインの途中で、まだセッションがないため）。代わりに、[ログイン](create-session.md)で受け取った仮トークンが必要 |
| ロール | なし |
| リソース単位の制限 | 仮トークンのチャレンジのユーザーだけを対象にする |

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| X-Client-IP | － | クライアントの IP アドレス（[ログイン](create-session.md)と同じ） |
| X-Client-User-Agent | － | クライアントの User-Agent（[ログイン](create-session.md)と同じ） |

### パスパラメータ

なし

### クエリパラメータ

なし

### ボディ

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| challengeToken | string | ○ | 1〜128 文字 | 仮トークン。web が `__Host-mfa` Cookie から読んで送る |
| code | string | ○ | 半角数字 6 桁 | 確認コード |

```json
{
  "challengeToken": "<token>",
  "code": "123456"
}
```

## レスポンス

ステータス: 200

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| sessionToken | string | セッショントークン。web が `__Host-session` Cookie に入れ、`__Host-mfa` Cookie を消す |
| sessionExpiresAt | string | セッションの絶対期限（12 時間後） |

```json
{
  "sessionToken": "<token>",
  "sessionExpiresAt": "2026-12-10T21:00:00Z"
}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| MFA_CODE_INVALID | 400 | 確認コードが違う・期限切れ（区別しない）。`details` に残りの試行回数 `remainingAttempts` を入れる |
| MFA_CHALLENGE_INVALID | 401 | 仮トークンがない・期限切れ・使用済み・失敗回数の上限（5 回）に達した。画面はログインからやり直させる |
| RATE_LIMITED | 429 | 同じ IP アドレスから 15 分で 50 回を超えた。`Retry-After` ヘッダーを付ける |

```json
{
  "error": {
    "code": "MFA_CODE_INVALID",
    "message": "確認コードが正しくないか、有効期限が切れています。",
    "details": [{ "remainingAttempts": 3 }]
  }
}
```

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> rate{IP アドレスの回数制限<br/>（15 分で 50 回）を超えている}
    rate -->|はい| e429[429 RATE_LIMITED]
    rate -->|いいえ| valid{入力（必須・長さ・6 桁の数字）が正しい}
    valid -->|いいえ| e400v[400 VALIDATION_ERROR]
    valid -->|はい| find[仮トークンのハッシュで<br/>mfa_challenges を探す]
    find --> usable{チャレンジが使える<br/>（未使用・無効でない・期限内）}
    usable -->|いいえ| e401a[401 MFA_CHALLENGE_INVALID]
    usable -->|はい| active{ユーザーの状態が active}
    active -->|いいえ| e401b[401 MFA_CHALLENGE_INVALID]
    active -->|はい| code{確認コードの HMAC が一致し、<br/>code_expires_at を過ぎていない}
    code -->|いいえ| fail["failed_attempt_count を 1 増やし、<br/>監査ログ mfa_verification（failure）を記録する"]
    fail --> limit{失敗が 5 回に達した}
    limit -->|はい| inv[チャレンジの deleted_at を入れる]
    inv --> e401c[401 MFA_CHALLENGE_INVALID]
    limit -->|いいえ| e400[400 MFA_CODE_INVALID]
    code -->|はい| used[チャレンジの used_at を入れる]
    used --> ses[sessions にセッションを作り、<br/>users.last_login_at を更新する]
    ses --> slog["監査ログ mfa_verification（success）を記録する"]
    slog --> ok["200 セッショントークン"]
```

1. IP アドレスごとの回数制限を確かめる。
2. 入力（必須・長さ・確認コードが 6 桁の数字）を確かめる。
3. 仮トークンのハッシュで [mfa_challenges](../../db/tables/mfa_challenges.md) を探す（`purpose = 'login'`）。見つからない、`deleted_at`・`used_at` が入っている、`expires_at` を過ぎている場合は 401（`MFA_CHALLENGE_INVALID`）を返す。
4. ユーザーの状態が `active` でなくなっていたら、401（`MFA_CHALLENGE_INVALID`）を返す。
5. 確認コードの HMAC を一定時間で比較し、`code_expires_at` を確かめる。
   - 失敗したら `failed_attempt_count` を 1 増やし、監査ログに `mfa_verification`（`failure`）を記録する。5 回に達したら `deleted_at` を入れて 401（`MFA_CHALLENGE_INVALID`）を、それ以外は 400（`MFA_CODE_INVALID`）を返す。
6. 成功したら `used_at` を入れ、[sessions](../../db/tables/sessions.md) にセッションを作る（`previous_login_at` に更新前の `users.last_login_at` を入れる）。`users.last_login_at` を現在に更新する。
7. 監査ログに `mfa_verification`（`success`）を記録し、セッショントークンを返す。

読み書きするテーブル: [mfa_challenges](../../db/tables/mfa_challenges.md)（読み・更新）、[users](../../db/tables/users.md)（読み・更新）、[sessions](../../db/tables/sessions.md)（作成）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [認証](../../feature/authentication.md#多要素認証mfa)
- 画面: [多要素認証](../../screen/login-mfa.md)
- API: [ログイン](create-session.md)、[確認コードの再送](create-mfa-code.md)
