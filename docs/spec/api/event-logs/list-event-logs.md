# イベントログの一覧

## 概要

イベントログ（バッチ・Webhook などの実行の記録）を、期間・種類・状態で絞り込み、新しい順にページングして返す API です。[ログ](../../feature/logs.md)のイベントログの画面で使います。

## メソッド・パス

`GET /event-logs`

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

期間は開始日時（`startedAt`）で絞り込む。

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| from | string | － | ISO 8601 の日時 | 期間の開始（この日時を含む）。既定は `to` の 7 日前 |
| to | string | － | ISO 8601 の日時。`from` より後。`from` からの期間は 366 日以内 | 期間の終了（この日時を含まない）。既定は現在 |
| eventType | string | － | `batch` / `webhook` / `system` | 種類で絞り込む |
| status | string | － | `started` / `succeeded` / `failed` | 状態で絞り込む |
| page | integer | － | 1 以上 | ページ（既定 1） |
| perPage | integer | － | 1〜100 | 1 ページの件数（既定 20） |

- 並び順は `startedAt` の降順に固定する（同じ日時のときは ID の降順）。

## レスポンス

ステータス: 200

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| items | array\<object\> | イベントログの配列（要素は下の表） |
| page | integer | ページ |
| perPage | integer | 1 ページの件数 |
| totalCount | integer | 条件に合う件数 |

items の要素:

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| id | string | イベントログの ID |
| eventType | string | 種類（`batch` / `webhook` / `system`） |
| name | string | イベントの名前 |
| status | string | 状態（`started` / `succeeded` / `failed`） |
| message | string \| null | 結果の概要 |
| detail | object \| null | 補足の情報（処理件数など） |
| startedAt | string | 開始日時 |
| finishedAt | string \| null | 終了日時。実行中は null |

```json
{
  "items": [
    {
      "id": "10",
      "eventType": "batch",
      "name": "cleanup-expired-auth-data",
      "status": "succeeded",
      "message": "期限切れの認証データ 15 件を削除しました。",
      "detail": { "sessions": 12, "authTokens": 2, "mfaChallenges": 1 },
      "startedAt": "2026-12-10T03:00:00Z",
      "finishedAt": "2026-12-10T03:00:02Z"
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
    valid -->|はい| search["event_logs を条件で検索する（deleted_at IS NULL）"]
    search --> ok[200 イベントログの一覧]
```

1. セッションとロール（`admin`）を確かめる。
2. クエリ（`from`・`to`・`eventType`・`status`・`page`・`perPage`）を確かめる。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. [event_logs](../../db/tables/event_logs.md) を条件で検索する（`deleted_at IS NULL`）。
4. 200 でイベントログの一覧を返す。

読み書きするテーブル: [event_logs](../../db/tables/event_logs.md)（読み）

## 関連

- 機能: [ログ](../../feature/logs.md#イベントログ)
- 画面: [イベントログ](../../screen/event-log-list.md)
