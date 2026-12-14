# ユーザーの取得

## 概要

管理者が、指定したユーザーの情報を取得する API です。[ユーザー管理](../../feature/user-management.md)の編集画面で使います。

## メソッド・パス

`GET /users/{userId}`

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

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| userId | string | ○ | 英小文字と数字の 20 文字（[users](../../db/tables/users.md).user_id） | ユーザー ID |

### クエリパラメータ

なし

### ボディ

なし

## レスポンス

ステータス: 200

項目は [ユーザーの一覧](list-users.md) の要素と同じ。

```json
{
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
  }
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| なし | | |

- ユーザーがいない・削除済みのときは 404（`NOT_FOUND`）を返す。

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| role{ロールが admin}
    role -->|いいえ| e403[403 PERMISSION_DENIED]
    role -->|はい| valid{userId の形式が正しい}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| find["users を user_id で探す<br/>（deleted_at IS NULL。avatar_image は読まない）"]
    find --> exists{ユーザーがいる}
    exists -->|いいえ| e404[404 NOT_FOUND]
    exists -->|はい| ok[200 ユーザーの情報]
```

1. セッションとロール（`admin`）を確かめる。
2. パスの `userId` の形式を確かめる。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. [users](../../db/tables/users.md) から `user_id` で読む（`deleted_at IS NULL`。`avatar_image` は読まない）。いなければ 404（`NOT_FOUND`）を返す。
4. 200 でユーザーの情報を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み）

## 関連

- 機能: [ユーザー管理](../../feature/user-management.md)
- 画面: [ユーザーの編集](../../screen/user-edit.md)
