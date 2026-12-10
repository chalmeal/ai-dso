# users

## 概要

システムを使う利用者（ユーザー）を管理するテーブルです。ログインの認証情報、ロール、状態、MFA の設定、アイコンを持ちます。
[認証](../../feature/authentication.md)、[個人設定](../../feature/personal-settings.md)、[ユーザー管理](../../feature/user-management.md)の各機能で使います。

## カラム定義

| カラム名 | 型 | NULL | デフォルト | キー | 説明 |
| --- | --- | --- | --- | --- | --- |
| id | bigint | － | 自動採番（identity） | PK | サロゲートキー。DB の中だけで使い（ほかのテーブルの外部キーが参照する）、API・画面には出さない |
| user_id | varchar(20) | － | | UK | ユーザー ID。英小文字と数字の 20 文字のランダムな文字列で、登録のときにアプリが暗号論的に安全な乱数で作り、あとから変えない。画面の「ユーザー ID」、API のユーザーの `id`・`{userId}` に使う |
| email | varchar(254) | － | | UK | メールアドレス。ログインの ID として使う。英小文字に正規化して保存する |
| name | varchar(50) | － | | | ユーザー名 |
| role | varchar(20) | － | | | ロール（`admin` / `normal`）。定義は [roles.md](../../feature/roles.md) |
| status | varchar(20) | － | `'invited'` | | 状態（`invited`: 招待中 / `active`: 有効 / `disabled`: 無効）。状態遷移は [ユーザー管理](../../feature/user-management.md#状態遷移) を参照 |
| password_hash | varchar(255) | ○ | | | パスワードの Argon2id のハッシュ（PHC 文字列形式。パラメーターとソルトを含む）。NULL はパスワードをまだ設定していないこと（招待中）を表す |
| password_changed_at | timestamptz(3) | ○ | | | パスワードを最後に設定・変更した日時（UTC）。NULL はまだ設定していないことを表す |
| is_mfa_enabled | boolean | － | `false` | | 本人が MFA を有効にしているか。設定 `MFA_REQUIRED=true` のときは、この値にかかわらず MFA を求める |
| failed_login_count | integer | － | `0` | | ログインの連続失敗回数。ログインに成功したら 0 に戻す |
| locked_until | timestamptz(3) | ○ | | | ロックの解除日時（UTC）。NULL はロックされていないことを表す |
| last_login_at | timestamptz(3) | ○ | | | 前回ログインした日時（UTC）。NULL はまだログインしていないことを表す |
| avatar_image | bytea | ○ | | | アイコンの画像（PNG・JPEG・WebP、1MB まで）。NULL はアイコンを設定していないことを表す |
| avatar_content_type | varchar(20) | ○ | | | アイコンの画像の形式（`image/png` / `image/jpeg` / `image/webp`）。ファイルの先頭のバイトで判定した値を入れる。NULL はアイコンを設定していないことを表す |
| created_at | timestamptz(3) | － | `now()` | | 作成日時（UTC）。管理者が登録した日時 |
| updated_at | timestamptz(3) | － | `now()` | | 更新日時（UTC） |
| deleted_at | timestamptz(3) | ○ | | | 削除日時（UTC）。NULL は削除されていないことを表す。テンプレートではユーザーを削除する機能はなく、無効化（`status = 'disabled'`）で代える |

## インデックス

| インデックス名 | カラム | 一意 | 目的 |
| --- | --- | --- | --- |
| uq_users_user_id | user_id | ○ | ユーザー ID を一意にする。削除済みの行も含める（ID を使い回さない）。API でユーザーを指定するときの検索にも使う |
| uq_users_email | email（`deleted_at IS NULL` の行だけ） | ○ | 削除されていないユーザーの中でメールアドレスを一意にする。ログインのときの検索にも使う |
| idx_users_role_status | role, status | － | ユーザーの一覧の絞り込み |

## 制約

| 種類 | 対象カラム | 内容 |
| --- | --- | --- |
| チェック制約 | user_id | `user_id ~ '^[a-z0-9]{20}$'` |
| チェック制約 | role | `role IN ('admin', 'normal')` |
| チェック制約 | status | `status IN ('invited', 'active', 'disabled')` |
| チェック制約 | email | `email = lower(email)`（英小文字に正規化して保存する） |
| チェック制約 | failed_login_count | `failed_login_count >= 0` |
| チェック制約 | avatar_content_type | `avatar_content_type IN ('image/png', 'image/jpeg', 'image/webp')` |
| チェック制約 | avatar_image, avatar_content_type | 両方とも NULL か、両方とも NULL でない |
| チェック制約 | avatar_image | `octet_length(avatar_image) <= 1048576`（1MB まで。API でも同じ制限をする） |
| チェック制約 | status, password_hash | `status <> 'active' OR password_hash IS NOT NULL`（有効なユーザーは必ずパスワードを持つ。招待中のまま無効にしたユーザーは、パスワードを持たないことがある） |

- 一意制約 `uq_users_email` は、削除済みの行を含めない（部分インデックス）。`uq_users_user_id` は削除済みの行も含める。
- 主キー（`id`）と外に見せる ID（`user_id`）を分ける。連番の `id` を外に出さないことで、ユーザー数の推測や ID の総当たりをしにくくする。
- ほかのテーブルの `user_id`・`actor_user_id`（外部キー）は、この表の `id` を参照する。この表の `user_id` とは別のものなので、取り違えないこと。

## 機微情報

| カラム | 種類 | 保護方法 |
| --- | --- | --- |
| email | 個人情報 | 参照できるのは本人と `admin` だけ（API で制限する）。ログに出さない |
| name | 個人情報 | ログイン中のユーザーなら参照できる（監査ログの操作者の表示などに使う）。ログに出さない |
| password_hash | 認証情報 | Argon2id でハッシュ化し、平文や可逆な暗号化では保存しない。API のレスポンスとログに含めない |
| avatar_image | 個人情報（顔写真の可能性） | ログイン中のユーザーなら取得できる。画像のメタデータ（位置情報など）は消さないため、その旨を画面で案内する。Prisma Client の全体の設定（`omit`）で、既定では読まない（[ADR-023](../../../plan/20261208_feat-apps-template/003-app-base-features.md#adr-023-アイコンの画像は-users-テーブルに保存する)） |

## データ量

| 項目 | 内容 |
| --- | --- |
| 想定件数 | 数十〜数千件（社内の業務アプリケーションを想定）。プロジェクトに合わせて見直す |
| 保存期間 | 無効にしたユーザーも、監査ログの操作者を表示するために残す。退職者などの個人情報を消す必要がある場合の方法（物理削除・匿名化）は、プロジェクトで決める |

## 関連

- 機能: [認証](../../feature/authentication.md)、[個人設定](../../feature/personal-settings.md)、[ユーザー管理](../../feature/user-management.md)
- テーブル: [sessions](sessions.md)、[auth_tokens](auth_tokens.md)、[mfa_challenges](mfa_challenges.md)、[audit_logs](audit_logs.md)
- 計画: [003-app-base-features.md](../../../plan/20261208_feat-apps-template/003-app-base-features.md)
