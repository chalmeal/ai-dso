# パスワードの変更（本人）

## 概要

ログインしている本人が、現在のパスワードを入力して新しいパスワードに変える API です。変えたあと、今のセッション以外のセッションを無効にします。
[個人設定](../../feature/personal-settings.md)のセキュリティで使います。

## メソッド・パス

`PUT /me/password`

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
| currentPassword | string | ○ | 1〜128 文字 | 現在のパスワード（本人の確認） |
| newPassword | string | ○ | 12〜128 文字。よく使われるパスワード・メールアドレスやユーザー名を含むもの・現在のパスワードと同じものは不可 | 新しいパスワード（[パスワードの方針](../../feature/authentication.md#パスワード)） |

```json
{
  "currentPassword": "<current-password>",
  "newPassword": "<new-password>"
}
```

## レスポンス

ステータス: 200

ボディ: 空のオブジェクト

```json
{}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| CURRENT_PASSWORD_INCORRECT | 400 | 現在のパスワードが違う |
| RATE_LIMITED | 429 | 現在のパスワードの誤りが、ユーザーごとに 15 分で 5 回を超えた（[MFA の切り替え](update-my-mfa.md)の誤りと合わせて数える）。`Retry-After` ヘッダーを付ける |

- パスワードの方針違反は `VALIDATION_ERROR`（400）。`details` の各要素に `field` と `reason`（`too_short`・`too_long`・`common_password`・`contains_user_info`・`same_as_current`）を入れる。
- 現在のパスワードを先に確かめ、違うときは方針違反より `CURRENT_PASSWORD_INCORRECT` を優先する。

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| rate{"現在のパスワードの誤りが<br/>15 分で 5 回を超えている"}
    rate -->|はい| e429[429 RATE_LIMITED]
    rate -->|いいえ| valid{入力の形式が正しい}
    valid -->|いいえ| e400a[400 VALIDATION_ERROR]
    valid -->|はい| cur{現在のパスワードが正しい}
    cur -->|いいえ| fail["誤りの回数を数え<br/>監査ログ password_change（failure）を記録する"]
    fail --> e400b[400 CURRENT_PASSWORD_INCORRECT]
    cur -->|はい| policy{新しいパスワードが方針に合う}
    policy -->|いいえ| e400c[400 VALIDATION_ERROR]
    policy -->|はい| tx["同じトランザクションで<br/>password_hash・password_changed_at を更新し<br/>今のセッション以外の sessions を無効にし<br/>使っていない password_reset の auth_tokens を無効にし<br/>監査ログ password_change（success）を記録する"]
    tx --> ok[200]
```

1. セッションを確かめる。ユーザーごとの回数制限を確かめ、超えていれば 429（`RATE_LIMITED`）を返す。
2. 入力の形式（必須・長さの上限）を確かめる。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. 現在のパスワードを [users](../../db/tables/users.md).password_hash で検証する。違えば誤りの回数を数え、監査ログに `password_change`（`failure`）を記録して 400（`CURRENT_PASSWORD_INCORRECT`）を返す。
4. 新しいパスワードを方針で確かめる。合わなければ 400（`VALIDATION_ERROR`）を返す。
5. 同じトランザクションで次を行う。
   - `password_hash`（Argon2id）・`password_changed_at` を更新する。
   - そのユーザーの、今のセッション以外の [sessions](../../db/tables/sessions.md) を無効にする。
   - 使っていない `password_reset` の [auth_tokens](../../db/tables/auth_tokens.md) を無効にする。
   - 監査ログに `password_change`（`success`）を記録する。
6. 200 を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み・更新）、[sessions](../../db/tables/sessions.md)（更新）、[auth_tokens](../../db/tables/auth_tokens.md)（更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [個人設定](../../feature/personal-settings.md#パスワードの変更)、[認証](../../feature/authentication.md#セッション)
- 画面: [セキュリティ](../../screen/settings-security.md)
