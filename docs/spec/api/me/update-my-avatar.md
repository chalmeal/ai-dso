# アイコンの設定（本人）

## 概要

ログインしている本人のアイコンの画像を設定する API です。すでに設定されていれば置き換えます。
[個人設定](../../feature/personal-settings.md)の基本情報で使います。

## メソッド・パス

`PUT /me/avatar`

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
| Content-Type | ○ | `multipart/form-data` |

### パスパラメータ

なし

### クエリパラメータ

なし

### ボディ

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| file | ファイル | ○ | 1 バイト以上 1MB（1,048,576 バイト）以下。ファイルの先頭のバイトで PNG・JPEG・WebP のいずれかと判定できること | アイコンの画像。ファイル名・Content-Type は信用せず、使わない |

- `multipart/form-data` は JSON の共通ルールの例外とする（画像を送るため）。

## レスポンス

ステータス: 200

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| hasAvatar | boolean | `true` |
| avatarUpdatedAt | string | アイコンを変えた日時 |

```json
{
  "hasAvatar": true,
  "avatarUpdatedAt": "2026-12-10T09:00:00Z"
}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| PAYLOAD_TOO_LARGE | 413 | ファイル（またはリクエストのボディ）が 1MB を超える |

- 形式が PNG・JPEG・WebP でない（SVG を含む）、ファイルがない・空のときは `VALIDATION_ERROR`（400）を返す。`details` の要素に `field: "file"` と `reason`（`unsupported_type`・`empty`・`required`）を入れる。

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| size{ボディが 1MB を超える}
    size -->|はい| e413[413 PAYLOAD_TOO_LARGE]
    size -->|いいえ| file{ファイルがあり、空でない}
    file -->|いいえ| e400a["400 VALIDATION_ERROR<br/>（required・empty）"]
    file -->|はい| magic{"先頭のバイトが PNG・JPEG・WebP"}
    magic -->|いいえ| e400b["400 VALIDATION_ERROR<br/>（unsupported_type）"]
    magic -->|はい| tx["同じトランザクションで<br/>users の avatar_image・avatar_content_type を更新し<br/>監査ログ avatar_update（success）を記録する"]
    tx --> ok["200 hasAvatar・avatarUpdatedAt"]
```

1. セッションを確かめる。
2. リクエストのボディの大きさを確かめる（1MB と multipart の区切りの分を超えたら、読み終える前に 413 を返す）。
3. ファイルがない・空なら 400（`VALIDATION_ERROR`）を返す。
4. ファイルの先頭のバイト（マジックナンバー）で形式を判定する。PNG・JPEG・WebP でなければ 400（`VALIDATION_ERROR`）を返す。
5. 同じトランザクションで、[users](../../db/tables/users.md) の `avatar_image`・`avatar_content_type`（判定した形式）を更新し、監査ログに `avatar_update`（`success`）を記録する。画像そのものは記録しない。
6. 200 で `hasAvatar`・`avatarUpdatedAt` を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [個人設定](../../feature/personal-settings.md#アイコン)
- 画面: [基本情報](../../screen/settings-profile.md)
- API: [アイコンの削除](delete-my-avatar.md)、[アイコンの取得](../users/get-user-avatar.md)
