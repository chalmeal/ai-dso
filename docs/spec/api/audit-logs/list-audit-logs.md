# 監査ログの一覧

## 概要

監査ログを、期間・操作者・操作の種類・結果で絞り込み、新しい順にページングして返す API です。[ログ](../../feature/logs.md)の監査ログの画面で使います。

## メソッド・パス

`GET /audit-logs`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 必要（`Authorization: Bearer <セッショントークン>`） |
| ロール | admin |
| リソース単位の制限 | なし（admin はすべてのログを見られる） |

- `normal` が呼んだら 403（`PERMISSION_DENIED`）を返す。

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| Authorization | ○ | `Bearer <セッショントークン>` |

### パスパラメータ

なし

### クエリパラメータ

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| from | string | － | ISO 8601 の日時 | 期間の開始（この日時を含む）。既定は `to` の 7 日前 |
| to | string | － | ISO 8601 の日時。`from` より後。`from` からの期間は 366 日以内 | 期間の終了（この日時を含まない）。既定は現在 |
| actorUserId | string | － | 英小文字と数字の 20 文字（[users](../../db/tables/users.md).user_id） | 操作者のユーザー ID で絞り込む |
| action | string | － | [操作の種類](../../db/tables/audit_logs.md#操作の種類action)のいずれか | 操作の種類で絞り込む |
| result | string | － | `success` / `failure` | 結果で絞り込む |
| page | integer | － | 1 以上 | ページ（既定 1） |
| perPage | integer | － | 1〜100 | 1 ページの件数（既定 20） |

- 並び順は `createdAt` の降順に固定する（同じ日時のときは ID の降順）。

## レスポンス

ステータス: 200

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| items | array\<object\> | 監査ログの配列（要素は下の表） |
| page | integer | ページ |
| perPage | integer | 1 ページの件数 |
| totalCount | integer | 条件に合う件数 |

items の要素:

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| id | string | 監査ログの ID |
| createdAt | string | 操作の日時 |
| actor | object \| null | 操作者。特定できないときは null |
| actor.id | string | 操作者のユーザー ID（[users](../../db/tables/users.md).user_id） |
| actor.name | string | 操作者のユーザー名（今の値） |
| actor.hasAvatar | boolean | 操作者がアイコンを設定しているか |
| action | string | 操作の種類 |
| targetType | string \| null | 操作の対象の種類（`user`） |
| targetId | string \| null | 操作の対象の ID（対象がユーザーなら users.user_id） |
| result | string | 結果（`success` / `failure`） |
| ipAddress | string \| null | クライアントの IP アドレス |
| userAgent | string \| null | User-Agent |
| detail | object \| null | 補足の情報（[detail に入れる内容](../../db/tables/audit_logs.md#detail-に入れる内容)） |

```json
{
  "items": [
    {
      "id": "100",
      "createdAt": "2026-12-10T09:00:00Z",
      "actor": { "id": "a1b2c3d4e5f6g7h8i9j0", "name": "山田 太郎", "hasAvatar": true },
      "action": "user_update",
      "targetType": "user",
      "targetId": "k3m9x2p7q4w8r1t5y6z0",
      "result": "success",
      "ipAddress": "192.0.2.10",
      "userAgent": "Mozilla/5.0",
      "detail": { "changedFields": ["status"], "before": { "status": "active" }, "after": { "status": "disabled" } }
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
    role -->|はい| valid{"クエリが正しい（期間は 366 日以内）"}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| search["audit_logs を条件で検索し、操作者を users と結合する<br/>（avatar_image は読まない）"]
    search --> conv["actor_user_id（内部の id）を user_id に変える"]
    conv --> ok[200 監査ログの一覧]
```

1. セッションとロール（`admin`）を確かめる。
2. クエリ（`from`・`to`・`actorUserId`・`action`・`result`・`page`・`perPage`）を確かめる。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. [audit_logs](../../db/tables/audit_logs.md) を条件で検索し、操作者を [users](../../db/tables/users.md) と結合する（削除済みのユーザーも名前を表示する。`avatar_image` は読まない）。
4. `actor_user_id`（内部の id）を `user_id` に変え、200 で監査ログの一覧を返す。

読み書きするテーブル: [audit_logs](../../db/tables/audit_logs.md)（読み）、[users](../../db/tables/users.md)（読み）

- 監査ログの閲覧そのものは、監査ログに記録しない。

## 関連

- 機能: [ログ](../../feature/logs.md#監査ログ)
- 画面: [監査ログ](../../screen/audit-log-list.md)
