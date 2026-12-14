# ユーザーの一覧

## 概要

ユーザーの一覧を、検索・絞り込み・並び替え・ページングして返す API です。[ユーザー管理](../../feature/user-management.md)の一覧で使います。

## メソッド・パス

`GET /users`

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

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| q | string | － | 1〜254 文字 | ユーザー名・メールアドレスの部分一致で検索する（大文字・小文字を区別しない） |
| role | string | － | `admin` / `normal` | ロールで絞り込む |
| status | string | － | `invited` / `active` / `disabled` | 状態で絞り込む |
| page | integer | － | 1 以上 | ページ（既定 1） |
| perPage | integer | － | 1〜100 | 1 ページの件数（既定 20） |
| sort | string | － | `createdAt` / `-createdAt` / `name` / `-name` / `lastLoginAt` / `-lastLoginAt` | 並び順（既定 `-createdAt`）。同じ値のときは ID の降順。`lastLoginAt` が null の行は最後にする |

- 検索語の `%`・`_` はワイルドカードとして扱わず、文字として検索する。

## レスポンス

ステータス: 200

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| items | array\<object\> | ユーザーの配列（要素は下の表） |
| page | integer | ページ |
| perPage | integer | 1 ページの件数 |
| totalCount | integer | 条件に合う件数 |

items の要素:

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| id | string | ユーザー ID（[users](../../db/tables/users.md).user_id） |
| name | string | ユーザー名 |
| email | string | メールアドレス |
| role | string | ロール（`admin` / `normal`） |
| status | string | 状態（`invited` / `active` / `disabled`） |
| isMfaEnabled | boolean | 本人が MFA を有効にしているか |
| hasAvatar | boolean | アイコンを設定しているか |
| avatarUpdatedAt | string \| null | アイコンを最後に変えた日時。未設定は null |
| lastLoginAt | string \| null | 最後にログインした日時。まだログインしていなければ null |
| createdAt | string | 登録日時 |
| updatedAt | string | 更新日時 |

```json
{
  "items": [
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
  ],
  "page": 1,
  "perPage": 20,
  "totalCount": 1
}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| なし | | |

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| role{ロールが admin}
    role -->|いいえ| e403[403 PERMISSION_DENIED]
    role -->|はい| valid{クエリが正しい}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| search["users を条件で検索する<br/>（deleted_at IS NULL。avatar_image は読まない）"]
    search --> ok[200 ユーザーの一覧]
```

1. セッションとロール（`admin`）を確かめる。
2. クエリ（`q`・`role`・`status`・`page`・`perPage`・`sort`）を確かめる。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. [users](../../db/tables/users.md) を条件で検索する（`deleted_at IS NULL`。`avatar_image` は読まない）。
4. 200 でユーザーの一覧を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み）

## 関連

- 機能: [ユーザー管理](../../feature/user-management.md#一覧)
- 画面: [ユーザーの一覧](../../screen/user-list.md)
