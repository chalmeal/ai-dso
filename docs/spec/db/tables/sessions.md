# sessions

## 概要

ログインのセッションを管理するテーブルです。ログインが済んだら 1 行作り、ログアウトや失効のときに無効にします。
web はセッションのトークンを Cookie で持ち、backend はトークンのハッシュでこのテーブルを引いてセッションを確かめます（[ADR-018](../../../plan/20261208_feat-apps-template/003-app-base-features.md#adr-018-セッションは-backend-が-db-で管理しweb-が-__host--cookie-で持つ)）。
[認証](../../feature/authentication.md)の機能で使います。

## カラム定義

| カラム名 | 型 | NULL | デフォルト | キー | 説明 |
| --- | --- | --- | --- | --- | --- |
| id | bigint | － | 自動採番（identity） | PK | |
| user_id | bigint | － | | FK | セッションの持ち主（[users](users.md).id。users.user_id ではなく内部の id） |
| token_hash | varchar(64) | － | | UK | セッションのトークン（32 バイトの乱数）の SHA-256 のハッシュ（16 進数）。トークンそのものは保存しない |
| ip_address | varchar(45) | ○ | | | ログインしたときのクライアントの IP アドレス（IPv6 を含む）。NULL は取得できなかったことを表す |
| user_agent | varchar(512) | ○ | | | ログインしたときの User-Agent（512 文字を超える分は切り捨てる）。NULL は送られなかったことを表す |
| previous_login_at | timestamptz(3) | ○ | | | このセッションを作る前の、そのユーザーの前回のログイン日時（UTC）。ログインのときに [users](users.md).last_login_at の更新前の値を入れる。画面の「前回のログイン日時」に使う。NULL は初めてのログインであることを表す |
| last_accessed_at | timestamptz(3) | － | `now()` | | 最後にセッションを使った日時（UTC）。操作がないときの期限（既定 30 分）の判定に使う |
| expires_at | timestamptz(3) | － | | | セッションの絶対期限（UTC）。ログインした日時に最長の期限（既定 12 時間）を足した値 |
| created_at | timestamptz(3) | － | `now()` | | 作成日時（UTC）。ログインした日時 |
| updated_at | timestamptz(3) | － | `now()` | | 更新日時（UTC） |
| deleted_at | timestamptz(3) | ○ | | | 削除日時（UTC）。ログアウト・失効の日時。NULL は無効にしていないことを表す |

- セッションが有効なのは、`deleted_at IS NULL`、`expires_at > 現在`、`last_accessed_at + 操作がないときの期限 > 現在` をすべて満たすときだけとする。
- `last_accessed_at` は、リクエストのたびではなく、前回の更新から 1 分以上たったときだけ更新する（書き込みを減らすため。期限の判定の誤差は 1 分以内）。

## インデックス

| インデックス名 | カラム | 一意 | 目的 |
| --- | --- | --- | --- |
| uq_sessions_token_hash | token_hash | ○ | セッションの検証のときの検索。削除済みの行も含めて一意にする（同じトークンを使い回さない） |
| idx_sessions_user_id | user_id | － | ユーザーのセッションをまとめて失効させるとき |
| idx_sessions_expires_at | expires_at | － | 期限切れのセッションの削除（バッチ） |

## 制約

| 種類 | 対象カラム | 内容 |
| --- | --- | --- |
| 外部キー | user_id | [users](users.md).id を参照する。削除時は `CASCADE`（ユーザーを物理削除したら、そのセッションも消す） |
| チェック制約 | expires_at | `expires_at > created_at` |

## 機微情報

| カラム | 種類 | 保護方法 |
| --- | --- | --- |
| token_hash | 認証情報 | トークンそのものは保存せず、SHA-256 のハッシュだけを保存する（トークンは 32 バイトの乱数で推測できないため、ソルトや遅いハッシュは使わない）。API のレスポンスとログに含めない |
| ip_address, user_agent | 個人情報 | 画面には表示しない。調査のために DB に残し、期限が切れたら削除する |

## データ量

| 項目 | 内容 |
| --- | --- |
| 想定件数 | ユーザー数 × 同時にログインする端末の数 + 削除を待つ行。ログインのたびに 1 行増える |
| 保存期間 | 期限切れ・無効にしてから 7 日たった行を、バッチで物理削除する。認証のための一時的なデータで、残す必要がないため（ログインの記録は [audit_logs](audit_logs.md) に残る） |

## 関連

- 機能: [認証](../../feature/authentication.md)
- テーブル: [users](users.md)
- バッチ: [期限切れの認証データの削除](../../batch/cleanup-expired-auth-data.md)
