# パスワード再設定

## 概要

パスワード再発行のメールのリンク（トークン）を使って、新しいパスワードを設定する API です。
[認証](../../feature/authentication.md)の機能のパスワード再発行で使います。

## メソッド・パス

`POST /password-resets`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 不要（パスワードを忘れてログインできない利用者が呼ぶため）。代わりに、再発行のメールのトークンが必要 |
| ロール | なし |
| リソース単位の制限 | トークンのユーザーだけを対象にする |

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
| token | string | ○ | 1〜128 文字 | 再発行のトークン。画面がメールのリンクのフラグメントから読んで送る |
| newPassword | string | ○ | 12〜128 文字。よく使われるパスワード・メールアドレスやユーザー名を含むものは不可 | 新しいパスワード（[パスワードの方針](../../feature/authentication.md#パスワード)） |

```json
{
  "token": "<token>",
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
| TOKEN_INVALID | 400 | トークンが不正・期限切れ・使用済み（区別しない） |
| RATE_LIMITED | 429 | 同じ IP アドレスから 15 分で 20 回を超えた。`Retry-After` ヘッダーを付ける |

- パスワードの方針違反は `VALIDATION_ERROR`（400）。`details` の各要素に `field` と `reason`（`too_short`・`too_long`・`common_password`・`contains_user_info`）を入れる。
- トークンを先に確かめ、使えないときはパスワードの方針違反より `TOKEN_INVALID` を優先する。

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> rate{IP アドレスの回数制限<br/>（15 分で 20 回）を超えている}
    rate -->|はい| e429[429 RATE_LIMITED]
    rate -->|いいえ| valid{入力（必須・型）が正しい}
    valid -->|いいえ| e400v[400 VALIDATION_ERROR]
    valid -->|はい| find[トークンのハッシュで<br/>auth_tokens を探す]
    find --> usable{トークンが使え、<br/>ユーザーの状態が active}
    usable -->|いいえ| flog["監査ログ password_reset（failure）を記録する"]
    flog --> e400t[400 TOKEN_INVALID]
    usable -->|はい| policy{新しいパスワードが方針に合う}
    policy -->|いいえ| e400p[400 VALIDATION_ERROR]
    policy -->|はい| tx["同じトランザクションで:<br/>パスワードを更新し、ロックを解除する<br/>トークンを使用済みにし、ほかのトークンを無効にする<br/>すべてのセッションを無効にする<br/>監査ログ password_reset（success）を記録する"]
    tx --> ok["200（ログインはさせない）"]
```

1. IP アドレスごとの回数制限を確かめる。
2. 入力（必須・型）を確かめる。パスワードの方針はトークンを確かめたあとに確かめる（`TOKEN_INVALID` を優先する）。
3. トークンのハッシュで [auth_tokens](../../db/tables/auth_tokens.md) を探す（`purpose = 'password_reset'`）。使えない、またはユーザーの状態が `active` でない場合は、監査ログに `password_reset`（`failure`）を記録し、400（`TOKEN_INVALID`）を返す。
4. 新しいパスワードを方針で確かめる。合わなければ 400（`VALIDATION_ERROR`）を返す。
5. 同じトランザクションで次を行う。
   - [users](../../db/tables/users.md) の `password_hash`（Argon2id）・`password_changed_at` を更新し、`failed_login_count` を 0、`locked_until` を NULL にする。
   - トークンの `used_at` に現在を入れ、そのユーザーの使っていないトークン（両方の用途）を無効にする。
   - そのユーザーのすべての [sessions](../../db/tables/sessions.md) を無効にする。
   - 監査ログに `password_reset`（`success`）を記録する。
6. 200 を返す。ログインはさせない。

読み書きするテーブル: [auth_tokens](../../db/tables/auth_tokens.md)（読み・更新）、[users](../../db/tables/users.md)（読み・更新）、[sessions](../../db/tables/sessions.md)（更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [認証](../../feature/authentication.md#パスワード再発行初回パスワード設定)
- 画面: [パスワード再設定](../../screen/password-reset.md)
- API: [パスワード再発行の申請](create-password-reset-request.md)
