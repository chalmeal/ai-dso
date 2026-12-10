# mfa_challenges

## 概要

MFA（多要素認証）のために、メールで送る 6 桁の確認コードを管理するテーブルです（[ADR-019](../../../plan/20261208_feat-apps-template/003-app-base-features.md#adr-019-mfa-はメールで送る-6-桁の確認コードとし既定で全員に必須にする)）。
ログインのとき（パスワードの認証が通ってからコードを入力するまで）と、本人が MFA を有効にするときに使います。
[認証](../../feature/authentication.md)と [個人設定](../../feature/personal-settings.md)の機能で使います。

## カラム定義

| カラム名 | 型 | NULL | デフォルト | キー | 説明 |
| --- | --- | --- | --- | --- | --- |
| id | bigint | － | 自動採番（identity） | PK | |
| user_id | bigint | － | | FK | 対象のユーザー（[users](users.md).id。users.user_id ではなく内部の id） |
| purpose | varchar(20) | － | | | 用途（`login`: ログイン / `enable_mfa`: MFA の有効化） |
| challenge_token_hash | varchar(64) | ○ | | UK | ログインの途中の状態を表す仮トークン（32 バイトの乱数）の SHA-256 のハッシュ（16 進数）。`purpose = 'login'` のときだけ入れる。NULL は MFA の有効化（ログイン中のセッションで本人を特定するため、仮トークンを使わない）を表す |
| session_id | bigint | ○ | | FK | MFA を有効にしようとしているセッション（[sessions](sessions.md).id）。`purpose = 'enable_mfa'` のときだけ入れる。NULL はログインの用途を表す |
| code_hmac | varchar(64) | － | | | 確認コードの HMAC-SHA256（鍵は設定 `AUTH_SECRET`、16 進数）。確認コードそのものは保存しない |
| code_expires_at | timestamptz(3) | － | | | 確認コードの有効期限（UTC）。コードを送ってから 10 分。ただし `expires_at` より後にはしない |
| expires_at | timestamptz(3) | － | | | このチャレンジ（仮トークン）の有効期限（UTC）。作成から 10 分。再送しても延ばさない |
| failed_attempt_count | integer | － | `0` | | 確認コードの入力の失敗回数。5 回に達したら、このチャレンジを無効にする |
| resend_count | integer | － | `0` | | 確認コードを再送した回数（上限 3 回） |
| last_sent_at | timestamptz(3) | － | `now()` | | 最後に確認コードを送った日時（UTC）。再送の間隔（60 秒）の判定に使う |
| used_at | timestamptz(3) | ○ | | | 確認コードの検証に成功した日時（UTC）。NULL はまだ成功していないことを表す |
| created_at | timestamptz(3) | － | `now()` | | 作成日時（UTC） |
| updated_at | timestamptz(3) | － | `now()` | | 更新日時（UTC） |
| deleted_at | timestamptz(3) | ○ | | | 削除日時（UTC）。失敗回数の上限に達した、または同じ用途の新しいチャレンジを作ったために無効にした日時。NULL は無効にしていないことを表す |

- チャレンジが使えるのは、`deleted_at IS NULL`、`used_at IS NULL`、`expires_at > 現在` をすべて満たすときだけとする。確認コードが通るのは、さらに `code_expires_at > 現在` で、HMAC が一致するときだけとする（比較は一定時間で行う）。
- 再送すると、新しい確認コードを作って `code_hmac`・`code_expires_at`・`last_sent_at` を上書きする。前のコードは使えなくなる。
- 同じユーザー・同じ用途で新しいチャレンジを作ったら、それまでの使っていないチャレンジを無効にする。

## インデックス

| インデックス名 | カラム | 一意 | 目的 |
| --- | --- | --- | --- |
| uq_mfa_challenges_challenge_token_hash | challenge_token_hash（`challenge_token_hash IS NOT NULL` の行だけ） | ○ | ログインの途中で、仮トークンからチャレンジを探す |
| idx_mfa_challenges_user_id_purpose | user_id, purpose | － | 新しいチャレンジを作るときに古いものを無効にする。MFA の有効化のチャレンジを探す |
| idx_mfa_challenges_expires_at | expires_at | － | 期限切れのチャレンジの削除（バッチ） |

## 制約

| 種類 | 対象カラム | 内容 |
| --- | --- | --- |
| 外部キー | user_id | [users](users.md).id を参照する。削除時は `CASCADE` |
| 外部キー | session_id | [sessions](sessions.md).id を参照する。削除時は `CASCADE`（セッションを物理削除したら、そのセッションでの有効化のチャレンジも消す） |
| チェック制約 | purpose | `purpose IN ('login', 'enable_mfa')` |
| チェック制約 | purpose, challenge_token_hash, session_id | `purpose = 'login'` のときは `challenge_token_hash IS NOT NULL AND session_id IS NULL`、`purpose = 'enable_mfa'` のときは `challenge_token_hash IS NULL AND session_id IS NOT NULL` |
| チェック制約 | failed_attempt_count | `failed_attempt_count BETWEEN 0 AND 5` |
| チェック制約 | resend_count | `resend_count BETWEEN 0 AND 3` |
| チェック制約 | code_expires_at, expires_at | `code_expires_at <= expires_at` |

## 機微情報

| カラム | 種類 | 保護方法 |
| --- | --- | --- |
| code_hmac | 認証情報 | 6 桁のコードは総当たりしやすいため、鍵のないハッシュではなく、設定 `AUTH_SECRET` を鍵にした HMAC で保存する。失敗回数の上限と有効期限で総当たりを防ぐ。API のレスポンスとログに含めない |
| challenge_token_hash | 認証情報 | 仮トークンそのものは保存せず、SHA-256 のハッシュだけを保存する |

## データ量

| 項目 | 内容 |
| --- | --- |
| 想定件数 | MFA が必要なログインのたびに 1 行増える |
| 保存期間 | 期限切れ・使用済み・無効にしてから 7 日たった行を、バッチで物理削除する。認証のための一時的なデータで、残す必要がないため（MFA の成功・失敗の記録は [audit_logs](audit_logs.md) に残る） |

## 関連

- 機能: [認証](../../feature/authentication.md)、[個人設定](../../feature/personal-settings.md)
- テーブル: [users](users.md)、[sessions](sessions.md)
- バッチ: [期限切れの認証データの削除](../../batch/cleanup-expired-auth-data.md)
