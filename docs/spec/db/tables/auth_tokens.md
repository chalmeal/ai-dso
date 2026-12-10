# auth_tokens

## 概要

招待とパスワード再発行のメールのリンクに入れる、使い捨てのトークンを管理するテーブルです。
[認証](../../feature/authentication.md)（パスワード再発行・初回パスワード設定）と [ユーザー管理](../../feature/user-management.md)（招待）の機能で使います。

## カラム定義

| カラム名 | 型 | NULL | デフォルト | キー | 説明 |
| --- | --- | --- | --- | --- | --- |
| id | bigint | － | 自動採番（identity） | PK | |
| user_id | bigint | － | | FK | トークンの対象のユーザー（[users](users.md).id。users.user_id ではなく内部の id） |
| purpose | varchar(20) | － | | | 用途（`invitation`: 招待 / `password_reset`: パスワード再発行） |
| token_hash | varchar(64) | － | | UK | トークン（32 バイトの乱数）の SHA-256 のハッシュ（16 進数）。トークンそのものは保存しない |
| expires_at | timestamptz(3) | － | | | 有効期限（UTC）。招待は作成から 72 時間、パスワード再発行は 30 分 |
| used_at | timestamptz(3) | ○ | | | 使った日時（UTC）。NULL はまだ使っていないことを表す |
| created_at | timestamptz(3) | － | `now()` | | 作成日時（UTC）。メールを送った日時 |
| updated_at | timestamptz(3) | － | `now()` | | 更新日時（UTC） |
| deleted_at | timestamptz(3) | ○ | | | 削除日時（UTC）。新しいトークンを発行して無効にした日時。NULL は無効にしていないことを表す |

- トークンが使えるのは、`deleted_at IS NULL`、`used_at IS NULL`、`expires_at > 現在` をすべて満たすときだけとする。
- 同じユーザー・同じ用途で新しいトークンを発行したら、それまでのトークンの `deleted_at` に日時を入れて無効にする（使えるトークンは、ユーザー・用途ごとに 1 つだけ）。
- パスワードを設定・再設定したら、そのユーザーの使っていないトークン（両方の用途）をすべて無効にする。

## インデックス

| インデックス名 | カラム | 一意 | 目的 |
| --- | --- | --- | --- |
| uq_auth_tokens_token_hash | token_hash | ○ | トークンを使うときの検索。削除済みの行も含めて一意にする |
| idx_auth_tokens_user_id_purpose | user_id, purpose | － | 新しいトークンを発行するときに、古いトークンを無効にする |
| idx_auth_tokens_expires_at | expires_at | － | 期限切れのトークンの削除（バッチ） |

## 制約

| 種類 | 対象カラム | 内容 |
| --- | --- | --- |
| 外部キー | user_id | [users](users.md).id を参照する。削除時は `CASCADE`（ユーザーを物理削除したら、そのトークンも消す） |
| チェック制約 | purpose | `purpose IN ('invitation', 'password_reset')` |
| チェック制約 | expires_at | `expires_at > created_at` |

## 機微情報

| カラム | 種類 | 保護方法 |
| --- | --- | --- |
| token_hash | 認証情報 | トークンそのものは保存せず、SHA-256 のハッシュだけを保存する。API のレスポンスとログに含めない |

## データ量

| 項目 | 内容 |
| --- | --- |
| 想定件数 | 招待・再発行のメールを送るたびに 1 行増える。ユーザー数と同じ程度 |
| 保存期間 | 期限切れ・使用済み・無効にしてから 7 日たった行を、バッチで物理削除する。認証のための一時的なデータで、残す必要がないため（招待・再発行の記録は [audit_logs](audit_logs.md) に残る） |

## 関連

- 機能: [認証](../../feature/authentication.md)、[ユーザー管理](../../feature/user-management.md)
- テーブル: [users](users.md)
- バッチ: [期限切れの認証データの削除](../../batch/cleanup-expired-auth-data.md)
