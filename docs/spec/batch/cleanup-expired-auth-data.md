# 期限切れの認証データの削除（cleanup-expired-auth-data）

## 概要

期限が切れた、または無効にした認証のための一時的なデータ（セッション・招待と再発行のトークン・MFA の確認コード）を、DB から物理削除するバッチです。
認証のための一時的なデータを必要以上に残さないため（個人情報の IP アドレス・User-Agent を含む）と、テーブルが増え続けないために実行します。
実行の結果は [イベントログ](../feature/logs.md)に記録します。テンプレートでは、バッチとイベントログの記録のサンプルも兼ねます。

## 実行タイミング

| 項目 | 内容 |
| --- | --- |
| 契機 | スケジュール |
| スケジュール | `0 3 * * *`（JST）。毎日 1 回。スケジュール実行の仕組み（ECS のスケジュールタスクなど）は infra で決める |
| 手動実行 | `pnpm --filter backend batch:cleanup`（開発環境・障害対応のとき） |

## 実行環境・権限

| 項目 | 内容 |
| --- | --- |
| 実行環境 | backend と同じコンテナイメージで、コマンドを変えて実行する（`node dist/batch/cleanup-expired-auth-data.js`）。設定は backend と同じ環境変数で渡す |
| 実行権限 | アプリ用の DB ユーザー（`app`）。使うのは下の「入力・出力」のテーブルの SELECT・DELETE と、`event_logs` の INSERT・UPDATE だけ。`audit_logs` は扱わない（`app` は削除できない） |

## 入力・出力

| 区分 | 対象 | 種類 | 操作 | 備考 |
| --- | --- | --- | --- | --- |
| 入力・出力 | [sessions](../db/tables/sessions.md) | テーブル | 削除 | 下の「削除の条件」に当てはまる行 |
| 入力・出力 | [mfa_challenges](../db/tables/mfa_challenges.md) | テーブル | 削除 | 同上 |
| 入力・出力 | [auth_tokens](../db/tables/auth_tokens.md) | テーブル | 削除 | 同上 |
| 出力 | [event_logs](../db/tables/event_logs.md) | テーブル | 追加・更新 | 実行の開始と結果（`event_type = 'batch'`、`name = 'cleanup-expired-auth-data'`） |

### 削除の条件

保存期間（7 日）は、調査のために少し残しておく期間です。

| テーブル | 削除する行 |
| --- | --- |
| sessions | `expires_at`（絶対期限）から 7 日たった行、または `deleted_at`（ログアウト・失効）から 7 日たった行 |
| mfa_challenges | `expires_at` から 7 日たった行（使用済み・無効にした行も、期限から 7 日で消える） |
| auth_tokens | `expires_at` から 7 日たった行、または `used_at`・`deleted_at` から 7 日たった行 |

- 操作がないときの期限（`last_accessed_at` からの 30 分）で切れたセッションは、絶対期限から 7 日たったときに消える（最長でもログインから 12 時間 + 7 日）。
- `mfa_challenges` は `sessions` を参照している（削除時は `CASCADE`）ため、`sessions` を消すと、そのセッションでの MFA の有効化のチャレンジも消える。

## 処理フロー

1. `event_logs` に `status = 'started'` の行を作る。
2. 二重起動を防ぐため、ロックのためのトランザクションを始め、PostgreSQL のアドバイザリーロック（`pg_try_advisory_xact_lock`）を取る。このトランザクションは手順 4 が終わるまで開いておく。取れなければ、手順 6 の「失敗」としてメッセージ「ほかのプロセスが実行中のため、処理しませんでした」を記録して終わる。
3. `mfa_challenges`・`auth_tokens`・`sessions` の順に、削除の条件に当てはまる行を 1,000 件ずつ削除する（ロックのトランザクションとは別の接続で、1,000 件ごとにコミットする）。
4. テーブルごとの削除件数を数える。
5. ロックのトランザクションを終えて、ロックを外す（トランザクションが終われば、処理が失敗したときもロックは必ず外れる）。
6. `event_logs` の行を更新する。
   - 成功: `status = 'succeeded'`、`message` に削除件数の概要（例: 「セッション 12 件、確認コード 3 件、トークン 1 件を削除しました」）、`detail` に `{ "sessions": 12, "mfaChallenges": 3, "authTokens": 1 }`、`finished_at`
   - 失敗: `status = 'failed'`、`message` に失敗の概要（例: 「DB への接続に失敗しました」）、`finished_at`。詳細（例外の内容）はアプリのログ（標準出力）にだけ出す
7. 開始・終了・件数をアプリのログに出す。

## 処理量・時間

| 項目 | 内容 |
| --- | --- |
| 想定件数 | 1 日あたり、ログインの回数と同じ程度（数百〜数千件） |
| 想定時間 | 数秒 |
| タイムアウト | 10 分。超えたら処理を止め、失敗として記録する |

## 異常時の動作

| 項目 | 内容 |
| --- | --- |
| リトライ | しない。次の日の実行で、残った行も削除される（削除の条件は日付で決まるため） |
| 通知先 | イベントログ（管理者が画面で確かめる）とアプリのログ。失敗をアラートで通知する仕組み（ログの監視）は infra で決める |
| 終了コード | 成功は 0、失敗は 1 |

## 再実行

| 項目 | 内容 |
| --- | --- |
| 冪等性 | あり。何度実行しても、削除の条件に当てはまる行を消すだけで、結果は変わらない |
| 二重起動の防止 | PostgreSQL のアドバイザリーロック（トランザクション単位の `pg_try_advisory_xact_lock`） |
| 再開の方法 | 最初からやり直す（1,000 件ごとにコミットしているため、途中で止まっても削除済みの行は戻らず、残りを次の実行で消す） |

## セキュリティ上の考慮

- 実行権限は、アプリ用の DB ユーザーの範囲に限る（新しい権限を足さない）。
- イベントログとアプリのログには件数だけを出し、削除した行の中身（IP アドレス・User-Agent など）は出さない。

## 関連

- 機能: [認証](../feature/authentication.md)、[ログ](../feature/logs.md)
- テーブル: [sessions](../db/tables/sessions.md)、[mfa_challenges](../db/tables/mfa_challenges.md)、[auth_tokens](../db/tables/auth_tokens.md)、[event_logs](../db/tables/event_logs.md)
- 構成: [アプリケーション構成](../architecture/application.md)
