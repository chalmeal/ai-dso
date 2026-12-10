# ログ

## 概要

管理者（`admin`）が、システムで起きたことを確かめるための機能です。次の 2 種類のログを、画面で検索して見られます。

| ログ | 内容 | テーブル |
| --- | --- | --- |
| 監査ログ | 誰が・いつ・何をしたか（ログインなどの認証の操作と、設定・ユーザーを変える操作） | [audit_logs](../db/tables/audit_logs.md) |
| イベントログ | 利用者の操作ではないイベント（バッチ・Webhook など）の実行の状態と結果 | [event_logs](../db/tables/event_logs.md) |

ログを記録する共通の仕組みも、この機能に含みます。各機能はこの仕組みを使って記録します。

アプリのログ（標準出力の JSON。調査・監視のためのもの）とは別のものです。監査ログ・イベントログは画面で見るための業務データとして DB に保存し、同じ内容をアプリのログにも出します。

## 対応する要件

[要件定義書: アプリケーションの基本機能](../../requirement/app-base-features.md) の FR-LOG-01〜05、NFR-OPS-03

## 利用者・ロール

| 操作 | admin | normal | 備考 |
| --- | --- | --- | --- |
| 監査ログを見る | ○ | － | |
| イベントログを見る | ○ | － | |
| ログを変更・削除する | － | － | 画面・API では誰もできない。監査ログは DB の権限でも変更・削除できない |

## ユースケース

### 監査ログを見る

```mermaid
sequenceDiagram
    actor admin as 管理者
    participant screen as 画面（web）
    participant api as API（backend）
    admin->>screen: 期間・操作者・操作の種類・結果を指定する
    screen->>api: GET /audit-logs
    api-->>screen: 200（新しい順、ページング）
    screen-->>admin: 一覧を表示する
```

### イベントを記録する（バッチの例）

```mermaid
sequenceDiagram
    participant batch as バッチ
    participant db as DB
    batch->>db: event_logs に started で記録する
    alt 成功
        batch->>db: succeeded・結果の概要・処理件数で更新する
    else 失敗
        batch->>db: failed・失敗の概要で更新する
        Note over batch: 詳細はアプリのログ（標準出力）に出す
    end
```

- 管理者がイベントログを見る流れは、監査ログと同じ（`GET /event-logs`）。

## 業務ルール

### 監査ログ

| ルール | 内容 |
| --- | --- |
| 記録する操作 | [audit_logs](../db/tables/audit_logs.md#操作の種類action) の「操作の種類」。各機能の設計書の「監査ログ」の節に、その機能で記録する操作を書く |
| 記録する内容 | 日時・操作者・操作の種類・対象・結果・IP アドレス・User-Agent・補足（失敗の理由、変更した項目など） |
| 記録しない内容 | パスワード・トークン・確認コード・パスワードハッシュ。ログインの失敗で入力されたメールアドレス |
| 追記だけ | 記録した行は変更・削除しない。アプリ用の DB ユーザーから UPDATE・DELETE の権限を外す |
| 記録の失敗 | 監査ログを記録できなかったら、その操作も失敗にする（記録のない操作を残さないため）。同じトランザクションで記録する。ただし、ログインの失敗など、操作そのものが DB を変えない場合は、記録の失敗をアプリのログに出して処理を続ける |
| 表示する項目 | 日時・操作者（ユーザー名とアイコン。特定できないときは「—」）・操作・対象・結果・IP アドレス |
| 絞り込み | 期間（開始日時・終了日時）・操作者・操作の種類・結果 |
| 並び順 | 日時の新しい順 |
| ページング | 既定 20 件、上限 100 件 |
| 期間の既定 | 直近 7 日 |

### イベントログ

| ルール | 内容 |
| --- | --- |
| 記録するイベント | バッチの実行、Webhook の受信と処理、システムのイベント（プロジェクトで定める） |
| 記録する内容 | 種類・名前・状態・結果の概要・補足（処理件数など）・開始日時・終了日時 |
| 記録しない内容 | スタックトレース・SQL・秘密の値・個人情報・Webhook のペイロードそのもの。失敗の詳細はアプリのログに出す |
| 表示する項目 | 開始日時・種類・名前・状態・結果の概要・処理時間 |
| 絞り込み | 期間・種類・状態 |
| 並び順 | 開始日時の新しい順 |
| ページング | 既定 20 件、上限 100 件 |
| 期間の既定 | 直近 7 日 |
| サンプル | [期限切れの認証データを削除するバッチ](../batch/cleanup-expired-auth-data.md)が、実行ごとに記録する |

### 保存期間

- 監査ログ・イベントログとも、保存期間はプロジェクトの規程に合わせて決める。決まるまでは削除しない。
- 監査ログはアプリ用の DB ユーザーでは削除できないため、期間を過ぎた行の削除は運用（infra）で行う。

## 状態遷移

イベントログの状態（[event_logs](../db/tables/event_logs.md).status）の遷移です。

```mermaid
stateDiagram-v2
    [*] --> started: イベントの処理を始める
    started --> succeeded: 処理が成功する
    started --> failed: 処理が失敗する
    succeeded --> [*]
    failed --> [*]
    state "実行中（started）" as started
    state "成功（succeeded）" as succeeded
    state "失敗（failed）" as failed
```

| 遷移元 | 遷移先 | 操作 | 実行できるロール | 条件 |
| --- | --- | --- | --- | --- |
| （なし） | started | イベントの処理を始める | システム（バッチ・Webhook の処理） | |
| started | succeeded | 処理が成功する | システム | 終了日時を入れる |
| started | failed | 処理が失敗する | システム | 終了日時と失敗の概要を入れる |

- `succeeded`・`failed` からは遷移しない。再実行するときは、新しい行を作る。
- プロセスが途中で止まると、`started` のまま残ることがある。画面では、長い時間 `started` のままのものを見分けられるよう、処理時間を表示する。

## 扱うデータ

| データ | 個人情報・機密情報 | 説明 |
| --- | --- | --- |
| 監査ログの操作者・IP アドレス・User-Agent | 個人情報 | 管理者だけが見られる |
| イベントログの結果の概要・補足 | 機密情報を含みうる | 入れる内容を概要と件数などに限る。管理者だけが見られる |

## 関連

- テーブル: [audit_logs](../db/tables/audit_logs.md)、[event_logs](../db/tables/event_logs.md)、[users](../db/tables/users.md)
- 機能: [認証](authentication.md)、[個人設定](personal-settings.md)、[ユーザー管理](user-management.md)（監査ログを記録する機能）
- 画面: [監査ログ](../screen/audit-log-list.md)、[イベントログ](../screen/event-log-list.md)
- API: [`GET /audit-logs`](../api/audit-logs/list-audit-logs.md)、[`GET /event-logs`](../api/event-logs/list-event-logs.md)
- バッチ: [期限切れの認証データの削除](../batch/cleanup-expired-auth-data.md)
