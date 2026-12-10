# event_logs

## 概要

バッチ・Webhook など、利用者の操作ではないイベントの実行を記録するテーブルです。管理者が画面で、実行の状態や失敗を確かめます。
[ログ](../../feature/logs.md)の機能で使います。テンプレートでは、サンプルバッチ（期限切れの認証データの削除）が記録します。

## カラム定義

| カラム名 | 型 | NULL | デフォルト | キー | 説明 |
| --- | --- | --- | --- | --- | --- |
| id | bigint | － | 自動採番（identity） | PK | |
| event_type | varchar(20) | － | | | イベントの種類（`batch`: バッチ / `webhook`: Webhook / `system`: システム） |
| name | varchar(100) | － | | | イベントの名前（例: バッチ名 `cleanup-expired-auth-data`）。英小文字のハイフン区切り |
| status | varchar(20) | － | `'started'` | | 状態（`started`: 実行中 / `succeeded`: 成功 / `failed`: 失敗）。状態遷移は [ログ](../../feature/logs.md#状態遷移) を参照 |
| message | varchar(1000) | ○ | | | 結果の概要（例: 「期限切れのセッション 12 件を削除しました」）。失敗のときは失敗の概要。NULL はまだ結果がないことを表す |
| detail | jsonb | ○ | | | 補足の情報（例: 処理件数）。NULL は補足がないことを表す |
| started_at | timestamptz(3) | － | `now()` | | 開始日時（UTC） |
| finished_at | timestamptz(3) | ○ | | | 終了日時（UTC）。NULL はまだ終わっていないことを表す |
| created_at | timestamptz(3) | － | `now()` | | 作成日時（UTC） |
| updated_at | timestamptz(3) | － | `now()` | | 更新日時（UTC） |
| deleted_at | timestamptz(3) | ○ | | | 削除日時（UTC）。NULL は削除されていないことを表す |

- `message`・`detail` には、スタックトレース・SQL・秘密の値・個人情報を入れない。失敗の詳細はアプリのログ（標準出力）に出し、ここには概要だけを入れる。
- Webhook を受けるときは、受け取った内容（ペイロード）をそのまま `detail` に入れない。必要な項目だけを選んで入れる。

## インデックス

| インデックス名 | カラム | 一意 | 目的 |
| --- | --- | --- | --- |
| idx_event_logs_started_at | started_at | － | 期間での絞り込みと、新しい順の並び替え |
| idx_event_logs_event_type_status | event_type, status | － | 種類・状態での絞り込み |

## 制約

| 種類 | 対象カラム | 内容 |
| --- | --- | --- |
| チェック制約 | event_type | `event_type IN ('batch', 'webhook', 'system')` |
| チェック制約 | status | `status IN ('started', 'succeeded', 'failed')` |
| チェック制約 | status, finished_at | `status = 'started'` のときは `finished_at IS NULL`、それ以外のときは `finished_at IS NOT NULL` |
| チェック制約 | finished_at | `finished_at IS NULL OR finished_at >= started_at` |

## 機微情報

| カラム | 種類 | 保護方法 |
| --- | --- | --- |
| message, detail | 機密情報を含みうる | 入れる内容を概要と件数などに限る（上の説明）。参照できるのは `admin` だけ（API で制限する） |

## データ量

| 項目 | 内容 |
| --- | --- |
| 想定件数 | バッチ・Webhook の実行 1 回につき 1 行 |
| 保存期間 | プロジェクトの規程に合わせて決める（決まるまでは削除しない） |

## 関連

- 機能: [ログ](../../feature/logs.md)
- バッチ: [期限切れの認証データの削除](../../batch/cleanup-expired-auth-data.md)
