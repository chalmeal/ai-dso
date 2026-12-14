# アイコンの取得

## 概要

指定したユーザーのアイコンの画像を返す API です。トップバー、基本情報、ユーザーの一覧、監査ログの操作者などの表示に使います。
ブラウザは backend を直接呼ばず、web の Route Handler（`GET /avatars/{userId}`）がセッション付きで呼んで返します。

## メソッド・パス

`GET /users/{userId}/avatar`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 必要（`Authorization: Bearer <セッショントークン>`） |
| ロール | admin、normal |
| リソース単位の制限 | ログイン中のユーザーなら、誰のアイコンでも取得できる（画面の表示に使うため。[個人設定](../../feature/personal-settings.md#アイコン)）。削除済みのユーザーは対象にしない |

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| Authorization | ○ | `Bearer <セッショントークン>` |

### パスパラメータ

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| userId | string | ○ | 英小文字と数字の 20 文字（[users](../../db/tables/users.md).user_id） | ユーザー ID |

### クエリパラメータ

なし

- web はキャッシュの切り替えのために `?v=<avatarUpdatedAt>` を付けて呼んでよい。backend は値を使わない。

### ボディ

なし

## レスポンス

ステータス: 200

ボディ: 画像のバイナリ

| ヘッダー | 値 |
| --- | --- |
| Content-Type | 保存したときに判定した形式（`image/png` / `image/jpeg` / `image/webp`） |
| X-Content-Type-Options | `nosniff` |
| Content-Disposition | `inline` |
| Cache-Control | `no-store`（個人の情報のためキャッシュさせない。base-sec BS-WEB-05） |

- JSON の共通ルールの例外とする（画像を返すため）。

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| なし | | |

- ユーザーがいない・削除済み・アイコンを設定していないときは 404（`NOT_FOUND`）を返す。

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| valid{userId の形式が正しい}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| find["users を user_id で探し<br/>avatar_image・avatar_content_type だけを読む<br/>（deleted_at IS NULL）"]
    find --> exists{ユーザーがいて、アイコンを設定している}
    exists -->|いいえ| e404[404 NOT_FOUND]
    exists -->|はい| ok["200 画像<br/>（判定した Content-Type・nosniff）"]
```

1. セッションを確かめる。
2. パスの `userId` の形式を確かめる。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. [users](../../db/tables/users.md) から `user_id` で探し、`avatar_image`・`avatar_content_type` だけを読む（`deleted_at IS NULL`）。ユーザーがいない、またはアイコンを設定していなければ 404（`NOT_FOUND`）を返す。
4. 200 で画像と上のヘッダーを返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み）

- 監査ログには記録しない（参照だけのため）。

## 関連

- 機能: [個人設定](../../feature/personal-settings.md#アイコン)
- 画面: [ログイン後の共通レイアウト](../../screen/layout.md)、[基本情報](../../screen/settings-profile.md)、[ユーザーの一覧](../../screen/user-list.md)、[監査ログ](../../screen/audit-log-list.md)
- API: [アイコンの設定](../me/update-my-avatar.md)
