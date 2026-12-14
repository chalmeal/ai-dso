# ユーザーの登録

## 概要

管理者がユーザーを登録し、招待メールを送る API です。登録したユーザーの状態は `invited` になります。
[ユーザー管理](../../feature/user-management.md)の登録で使います。

## メソッド・パス

`POST /users`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 必要（`Authorization: Bearer <セッショントークン>`） |
| ロール | admin |
| リソース単位の制限 | なし（admin はすべてのユーザーを扱える）。削除済み（`deleted_at` が NULL でない）のユーザーは対象にしない |

- `normal` が呼んだら 403（`PERMISSION_DENIED`）を返す。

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
| name | string | ○ | 前後の空白を取り除いたあとで 1〜50 文字。制御文字は不可 | ユーザー名 |
| email | string | ○ | メールアドレスの形式、254 文字以内。英小文字に正規化する | メールアドレス |
| role | string | ○ | `admin` / `normal` | ロール |

- 状態・パスワードなど、上の表にない項目は受け付けない（`VALIDATION_ERROR`）。

```json
{
  "name": "佐藤 花子",
  "email": "user2@example.com",
  "role": "normal"
}
```

## レスポンス

ステータス: 201

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| user | object | 登録したユーザー（項目は [ユーザーの一覧](list-users.md) の要素と同じ） |
| invitationEmailSent | boolean | 招待メールを送れたか。`false` のときは、画面で送信に失敗したことを伝え、編集画面からの再送を案内する |

```json
{
  "user": {
    "id": "k3m9x2p7q4w8r1t5y6z0",
    "name": "佐藤 花子",
    "email": "user2@example.com",
    "role": "normal",
    "status": "invited",
    "isMfaEnabled": false,
    "hasAvatar": false,
    "avatarUpdatedAt": null,
    "lastLoginAt": null,
    "createdAt": "2026-12-10T09:00:00Z",
    "updatedAt": "2026-12-10T09:00:00Z"
  },
  "invitationEmailSent": true
}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| EMAIL_ALREADY_USED | 409 | メールアドレスが、削除されていない別のユーザーで使われている |

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| role{ロールが admin}
    role -->|いいえ| e403[403 PERMISSION_DENIED]
    role -->|はい| valid{入力が正しい}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| dup{"メールアドレスが<br/>削除されていない別のユーザーで使われている"}
    dup -->|はい| e409[409 EMAIL_ALREADY_USED]
    dup -->|いいえ| tx["同じトランザクションで<br/>users にユーザーを作り（invited、user_id を作る）<br/>auth_tokens に招待のトークンを作り（期限 72 時間）<br/>監査ログ user_creation（success）を記録する"]
    tx --> send[コミットしたあと、招待メールを送る]
    send --> sent{送信に成功した}
    sent -->|はい| ok1["201 invitationEmailSent: true"]
    sent -->|いいえ| log[ログに出す] --> ok2["201 invitationEmailSent: false"]
```

1. セッションとロール（`admin`）を確かめる。
2. 入力（ユーザー名・メールアドレス・ロール）を確かめる。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. 同じトランザクションで次を行う。
   - [users](../../db/tables/users.md) にユーザーを作る（`status = 'invited'`、`password_hash` は NULL、`user_id` は英小文字と数字の 20 文字を乱数で作る）。メールアドレスの一意制約の違反は 409（`EMAIL_ALREADY_USED`）にする。
   - [auth_tokens](../../db/tables/auth_tokens.md) に招待のトークン（`purpose = 'invitation'`、期限 72 時間）を作る。
   - 監査ログに `user_creation`（`success`、対象 `user`、`detail.role`）を記録する。
4. コミットしたあと、`<APP_BASE_URL>/password/setup#token=<トークン>` のリンクを招待メールで送る。送信に失敗しても登録は取り消さず、ログに出して `invitationEmailSent: false` を返す。
5. 201 でユーザーの情報と `invitationEmailSent` を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（作成）、[auth_tokens](../../db/tables/auth_tokens.md)（作成）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [ユーザー管理](../../feature/user-management.md#ユーザーを登録する招待)
- 画面: [ユーザーの登録](../../screen/user-create.md)
- API: [招待の受諾](../auth/create-invitation-acceptance.md)、[招待の再送](create-user-invitation.md)
