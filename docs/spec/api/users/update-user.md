# ユーザーの更新

## 概要

管理者が、ユーザーのユーザー名・メールアドレス・ロール・状態を変える API です。[ユーザー管理](../../feature/user-management.md)の編集で使います。

## メソッド・パス

`PATCH /users/{userId}`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 必要（`Authorization: Bearer <セッショントークン>`） |
| ロール | admin |
| リソース単位の制限 | なし（admin はすべてのユーザーを扱える）。削除済み（`deleted_at` が NULL でない）のユーザーは対象にしない |

- `normal` が呼んだら 403（`PERMISSION_DENIED`）を返す。
- 自分自身のロールの変更と、自分自身の無効化はできない（409）。

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| Authorization | ○ | `Bearer <セッショントークン>` |
| X-Client-IP | － | クライアントの IP アドレス（[ログイン](../auth/create-session.md)と同じ） |
| X-Client-User-Agent | － | クライアントの User-Agent（[ログイン](../auth/create-session.md)と同じ） |

### パスパラメータ

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| userId | string | ○ | 英小文字と数字の 20 文字（[users](../../db/tables/users.md).user_id） | ユーザー ID |

### クエリパラメータ

なし

### ボディ

変える項目だけを指定する。1 つ以上の項目が必要。

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| name | string | － | 前後の空白を取り除いたあとで 1〜50 文字。制御文字は不可 | ユーザー名 |
| email | string | － | メールアドレスの形式、254 文字以内。英小文字に正規化する | メールアドレス |
| role | string | － | `admin` / `normal` | ロール |
| status | string | － | `active` / `disabled` | 状態。`active` は「有効にする」を表し、パスワードを設定済みなら `active`、未設定なら `invited` にする（[状態遷移](../../feature/user-management.md#状態遷移)） |

- パスワード・MFA の設定・ロックの状態など、上の表にない項目は受け付けない（`VALIDATION_ERROR`）。

```json
{
  "role": "admin",
  "status": "disabled"
}
```

## レスポンス

ステータス: 200

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| user | object | 更新したユーザー（項目は [ユーザーの一覧](list-users.md) の要素と同じ） |
| invitationEmailSent | boolean | この更新で招待メールを送ったか（招待中のユーザーのメールアドレスを変えたとき、無効から招待中に戻したとき）。送る必要がないときと、送信に失敗したときは `false` |

```json
{
  "user": {
    "id": "k3m9x2p7q4w8r1t5y6z0",
    "name": "佐藤 花子",
    "email": "user2@example.com",
    "role": "admin",
    "status": "disabled",
    "isMfaEnabled": false,
    "hasAvatar": false,
    "avatarUpdatedAt": null,
    "lastLoginAt": "2026-12-09T09:00:00Z",
    "createdAt": "2026-12-01T09:00:00Z",
    "updatedAt": "2026-12-10T09:00:00Z"
  },
  "invitationEmailSent": false
}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| EMAIL_ALREADY_USED | 409 | メールアドレスが、削除されていない別のユーザーで使われている |
| SELF_MODIFICATION_FORBIDDEN | 409 | 自分自身のロールを変えようとした、または自分自身を無効にしようとした |
| INVALID_STATUS_TRANSITION | 409 | 定義していない状態の遷移（例: 招待中のユーザーを「有効」にする） |

- ユーザーがいない・削除済みのときは 404（`NOT_FOUND`）を返す。
- 指定した値が今の値と同じ項目は、変更なしとして扱う（エラーにしない）。

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| role{ロールが admin}
    role -->|いいえ| e403[403 PERMISSION_DENIED]
    role -->|はい| valid{入力が正しい（1 つ以上の項目がある）}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| find["users を user_id で探す（deleted_at IS NULL）"]
    find --> exists{ユーザーがいる}
    exists -->|いいえ| e404[404 NOT_FOUND]
    exists -->|はい| self{自分自身のロールの変更・無効化}
    self -->|はい| e409a[409 SELF_MODIFICATION_FORBIDDEN]
    self -->|いいえ| trans{定義した状態の遷移}
    trans -->|いいえ| e409b[409 INVALID_STATUS_TRANSITION]
    trans -->|はい| dup{"メールアドレスが<br/>削除されていない別のユーザーで使われている"}
    dup -->|はい| e409c[409 EMAIL_ALREADY_USED]
    dup -->|いいえ| tx["同じトランザクションで<br/>users を更新し<br/>必要に応じて sessions・auth_tokens を無効にし<br/>必要に応じて招待のトークンを作り<br/>監査ログ user_update（success）を記録する"]
    tx --> mail["コミットしたあと、必要なメールを送る<br/>（変更前のメールアドレスへの通知・招待メール）"]
    mail --> ok["200 ユーザーの情報・invitationEmailSent"]
```

1. セッションとロール（`admin`）を確かめる。
2. 入力を確かめる（1 つ以上の項目が必要）。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. [users](../../db/tables/users.md) から `user_id` で対象を読む（`deleted_at IS NULL`）。いなければ 404（`NOT_FOUND`）を返す。
4. 自分自身のロールの変更・無効化なら 409（`SELF_MODIFICATION_FORBIDDEN`）、定義していない状態の遷移なら 409（`INVALID_STATUS_TRANSITION`）を返す。
5. 同じトランザクションで次を行う。
   - `users` を更新する。メールアドレスの一意制約の違反は 409（`EMAIL_ALREADY_USED`）にする。
   - ロールを変えた、無効にした、メールアドレスを変えたときは、そのユーザーのすべての [sessions](../../db/tables/sessions.md) を無効にする。
   - 無効にした、メールアドレスを変えたときは、使っていない [auth_tokens](../../db/tables/auth_tokens.md) を無効にする。
   - 招待中のユーザーのメールアドレスを変えたとき、無効から招待中に戻したときは、新しい招待のトークン（期限 72 時間）を作る。
   - 監査ログに `user_update`（`success`、対象 `user`、`detail.changedFields`、`role`・`status` は変更前後の値）を記録する。
6. コミットしたあと、必要なメールを送る。
   - メールアドレスを変えたとき: 変更前のメールアドレスに、変わったことを知らせる（新しいメールアドレスは本文に書かない）。
   - 招待のトークンを作ったとき: 新しいメールアドレスに招待メールを送る。
   - 送信に失敗しても更新は取り消さず、ログに出す。
7. 200 でユーザーの情報と `invitationEmailSent` を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み・更新）、[sessions](../../db/tables/sessions.md)（更新）、[auth_tokens](../../db/tables/auth_tokens.md)（作成・更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [ユーザー管理](../../feature/user-management.md#変更したときの影響)
- 画面: [ユーザーの編集](../../screen/user-edit.md)
