# 招待の受諾（初回パスワード設定）

## 概要

招待メールのリンク（トークン）を使って、招待されたユーザーが初回のパスワードを設定する API です。設定すると、ユーザーの状態が `invited` から `active` になります。
[認証](../../feature/authentication.md)の機能の初回パスワード設定で使います。

## メソッド・パス

`POST /invitation-acceptances`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 不要（パスワードをまだ持たないユーザーが呼ぶため）。代わりに、招待メールのトークンが必要 |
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
| token | string | ○ | 1〜128 文字 | 招待のトークン。画面がメールのリンクのフラグメントから読んで送る |
| email | string | ○ | メールアドレスの形式、254 文字以内（前後の空白は除いて確かめる） | 招待されたユーザーのメールアドレス。トークンのユーザーのメールアドレスと照合する（大文字・小文字は区別しない） |
| password | string | ○ | 12〜128 文字。よく使われるパスワード・メールアドレスやユーザー名を含むものは不可 | 設定するパスワード（[パスワードの方針](../../feature/authentication.md#パスワード)） |

```json
{
  "token": "<token>",
  "email": "user@example.com",
  "password": "<password>"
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
| TOKEN_INVALID | 400 | トークンが不正・期限切れ・使用済み、またはユーザーの状態が `invited` でない（区別しない） |
| RATE_LIMITED | 429 | 同じ IP アドレスから 15 分で 20 回を超えた。`Retry-After` ヘッダーを付ける |

- パスワードの方針違反は `VALIDATION_ERROR`（400）。`details` は [パスワード再設定](create-password-reset.md) と同じ。
- メールアドレスがトークンのユーザーのものと違うときは `VALIDATION_ERROR`（400）。`details` は `[{ "field": "email", "reason": "email_mismatch" }]`。トークンは使用済みにしない（入力し直せる）。

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> rate{IP アドレスの回数制限<br/>（15 分で 20 回）を超えている}
    rate -->|はい| e429[429 RATE_LIMITED]
    rate -->|いいえ| valid{入力（必須・型）が正しい}
    valid -->|いいえ| e400v[400 VALIDATION_ERROR]
    valid -->|はい| find[トークンのハッシュで<br/>auth_tokens を探す]
    find --> usable{トークンが使え、<br/>ユーザーの状態が invited}
    usable -->|いいえ| flog["監査ログ invitation_acceptance（failure）を記録する"]
    flog --> e400t[400 TOKEN_INVALID]
    usable -->|はい| email{メールアドレスが<br/>トークンのユーザーのものと一致する}
    email -->|いいえ| mlog["監査ログ invitation_acceptance（failure）を記録する"]
    mlog --> e400m["400 VALIDATION_ERROR<br/>（email_mismatch）"]
    email -->|はい| policy{パスワードが方針に合う}
    policy -->|いいえ| e400p[400 VALIDATION_ERROR]
    policy -->|はい| tx["同じトランザクションで:<br/>パスワードを設定し、状態を active にする<br/>トークンを使用済みにし、ほかのトークンを無効にする<br/>監査ログ invitation_acceptance（success）を記録する"]
    tx --> ok["200（ログインはさせない）"]
```

1. IP アドレスごとの回数制限を確かめる。
2. 入力（必須・型）を確かめる。パスワードの方針はトークンを確かめたあとに確かめる（`TOKEN_INVALID` を優先する）。
3. トークンのハッシュで [auth_tokens](../../db/tables/auth_tokens.md) を探す（`purpose = 'invitation'`）。使えない、またはユーザーの状態が `invited` でない場合は、監査ログに `invitation_acceptance`（`failure`）を記録し、400（`TOKEN_INVALID`）を返す。
4. メールアドレスを、トークンのユーザーのメールアドレスと照合する（前後の空白を除き、大文字・小文字を区別しない）。違えば、監査ログに `invitation_acceptance`（`failure`、詳細の理由 `email_mismatch`。入力されたメールアドレスは記録しない）を記録し、400（`VALIDATION_ERROR`）を返す。トークンは使用済みにしない。
5. パスワードを方針で確かめる。合わなければ 400（`VALIDATION_ERROR`）を返す。
6. 同じトランザクションで次を行う。
   - [users](../../db/tables/users.md) の `password_hash`（Argon2id）・`password_changed_at` を設定し、`status` を `active` にする（[状態遷移](../../feature/user-management.md#状態遷移)）。
   - トークンの `used_at` に現在を入れ、そのユーザーの使っていないトークンを無効にする。
   - 監査ログに `invitation_acceptance`（`success`）を記録する。
7. 200 を返す。ログインはさせない。

読み書きするテーブル: [auth_tokens](../../db/tables/auth_tokens.md)（読み・更新）、[users](../../db/tables/users.md)（読み・更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [認証](../../feature/authentication.md#初回パスワード設定)、[ユーザー管理](../../feature/user-management.md)
- 画面: [初回パスワード設定](../../screen/password-setup.md)
- API: [ユーザーの登録](../users/create-user.md)、[招待の再送](../users/create-user-invitation.md)
