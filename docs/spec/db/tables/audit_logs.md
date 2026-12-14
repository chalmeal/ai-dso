# audit_logs

## 概要

誰が・いつ・何をしたかを記録する監査ログのテーブルです。ログインなどの認証の操作と、設定やユーザーを変える操作を記録します。
追記だけにし、記録した行は変更・削除しません。管理者が画面で検索して見ます。
[ログ](../../feature/logs.md)の機能で使い、記録は [認証](../../feature/authentication.md)・[個人設定](../../feature/personal-settings.md)・[ユーザー管理](../../feature/user-management.md)の各機能が行います。

## カラム定義

| カラム名 | 型 | NULL | デフォルト | キー | 説明 |
| --- | --- | --- | --- | --- | --- |
| id | bigint | － | 自動採番（identity） | PK | |
| actor_user_id | bigint | ○ | | FK | 操作したユーザー（[users](users.md).id。users.user_id ではなく内部の id。API では users.user_id に変えて返す）。ログインの失敗では、入力されたメールアドレスのユーザーがいればそのユーザーを入れる。NULL は操作したユーザーを特定できないこと（存在しないメールアドレスでのログインの失敗・再発行の申請、システムの操作）を表す |
| action | varchar(50) | － | | | 操作の種類。値は下の「操作の種類」 |
| target_type | varchar(30) | ○ | | | 操作の対象の種類（`user`）。NULL は対象がない操作（ログイン・ログアウトなど、操作した本人が対象のもの）を表す |
| target_id | varchar(64) | ○ | | | 操作の対象の ID。対象がユーザーのときは [users](users.md).user_id（外に見せるユーザー ID）を入れる。NULL は対象がない操作を表す |
| result | varchar(10) | － | | | 結果（`success`: 成功 / `failure`: 失敗） |
| ip_address | varchar(45) | ○ | | | クライアントの IP アドレス。NULL は取得できなかったこと（CLI からの操作など）を表す |
| user_agent | varchar(512) | ○ | | | User-Agent（512 文字を超える分は切り捨てる）。NULL は送られなかったことを表す |
| detail | jsonb | ○ | | | 補足の情報（下の「detail に入れる内容」）。NULL は補足がないことを表す |
| created_at | timestamptz(3) | － | `now()` | | 作成日時（UTC）。操作の日時 |
| updated_at | timestamptz(3) | － | `now()` | | 更新日時（UTC）。行を更新しないため、常に `created_at` と同じ |
| deleted_at | timestamptz(3) | ○ | | | 削除日時（UTC）。行を削除しないため、常に NULL |

### 操作の種類（action）

| 値 | 操作 | 対象 |
| --- | --- | --- |
| `login` | ログイン（パスワードの認証） | なし |
| `mfa_verification` | 確認コードの検証（ログイン） | なし |
| `logout` | ログアウト | なし |
| `password_reset_request` | パスワード再発行の申請 | なし |
| `password_reset` | パスワード再設定 | なし |
| `invitation_acceptance` | 招待の受諾（初回パスワード設定） | なし |
| `profile_update` | ユーザー名の変更（本人） | なし |
| `avatar_update` | アイコンの設定（本人） | なし |
| `avatar_deletion` | アイコンの削除（本人） | なし |
| `password_change` | パスワードの変更（本人） | なし |
| `mfa_enable` | MFA の有効化（本人） | なし |
| `mfa_disable` | MFA の無効化（本人） | なし |
| `user_creation` | ユーザーの登録と招待（管理者） | `user` |
| `user_update` | ユーザーの更新（管理者） | `user` |
| `invitation_resend` | 招待の再送（管理者） | `user` |

- 種類を足すときは、チェック制約も変える（マイグレーションが必要）。

### detail に入れる内容

| 操作 | 内容 |
| --- | --- |
| 失敗した操作 | `reason`: 失敗の理由（例: `invalid_credentials`・`locked`・`code_invalid`・`code_expired`・`token_invalid`・`rate_limited`）。画面の利用者には理由を区別して見せない（[認証](../../feature/authentication.md#業務ルール)）が、監査ログには残す |
| `login` の失敗でロックした | `lockedUntil`: ロックの解除日時 |
| `user_update` | `changedFields`: 変更した項目の名前の配列。`role`・`status` は `before`・`after` に変更前後の値も入れる。メールアドレス・ユーザー名の値は入れない |
| `user_creation` | `role`: 登録したロール。CSV での登録のときは `source: "csv"` も入れる |

- パスワード・トークン・確認コード・パスワードハッシュは、どのカラムにも入れない。
- ログインの失敗で入力されたメールアドレスは保存しない（パスワードを誤ってメールアドレスの欄に入力していることがあるため）。

## インデックス

| インデックス名 | カラム | 一意 | 目的 |
| --- | --- | --- | --- |
| idx_audit_logs_created_at | created_at | － | 期間での絞り込みと、新しい順の並び替え |
| idx_audit_logs_actor_user_id | actor_user_id | － | 操作者での絞り込み |
| idx_audit_logs_action | action | － | 操作の種類での絞り込み |

## 制約

| 種類 | 対象カラム | 内容 |
| --- | --- | --- |
| 外部キー | actor_user_id | [users](users.md).id を参照する。削除時は `SET NULL`（ユーザーを物理削除しても、監査ログは残す） |
| チェック制約 | action | 上の「操作の種類」のいずれか |
| チェック制約 | result | `result IN ('success', 'failure')` |
| チェック制約 | target_type, target_id | 両方とも NULL か、両方とも NULL でない |
| チェック制約 | target_type | `target_type IN ('user')` |
| 権限 | テーブル全体 | アプリ用の DB ユーザー（`app`）から UPDATE・DELETE の権限を外す（マイグレーションで `REVOKE`）。`app` ができるのは SELECT・INSERT だけ |

## 機微情報

| カラム | 種類 | 保護方法 |
| --- | --- | --- |
| actor_user_id, ip_address, user_agent | 個人情報 | 参照できるのは `admin` だけ（API で制限する） |
| detail | 個人情報を含みうる | 入れる内容を上の表に限り、メールアドレス・ユーザー名・秘密の値は入れない |

## データ量

| 項目 | 内容 |
| --- | --- |
| 想定件数 | ログイン 1 回で 1〜2 行。ユーザー数 × 1 日のログイン回数 × 2 行 / 日 程度 |
| 保存期間 | プロジェクトの規程に合わせて決める（決まるまでは削除しない）。アプリ用の DB ユーザーでは削除できないため、期間を過ぎた行の削除は運用（infra）で行う |

## 関連

- 機能: [ログ](../../feature/logs.md)、[認証](../../feature/authentication.md)、[個人設定](../../feature/personal-settings.md)、[ユーザー管理](../../feature/user-management.md)
- テーブル: [users](users.md)
