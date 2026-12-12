# api（API 設計）

API 設計書を置くディレクトリです。ドメインごとにディレクトリを分け、1 API につき 1 ファイルを作成します。
記載ルールは [conventions.md](conventions.md) を参照してください。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [conventions.md](conventions.md) | 記載ルール |
| [errors.md](errors.md) | 共通エラー定義 |
| [health/](health/) | ヘルスチェック |
| [auth/](auth/) | 認証（ログイン・MFA・ログアウト・パスワード再発行・招待の受諾） |
| [me/](me/) | ログイン中のユーザー本人の情報と設定 |
| [users/](users/) | ユーザー管理 |
| [audit-logs/](audit-logs/) | 監査ログ |
| [event-logs/](event-logs/) | イベントログ |
| [settings/](settings/) | 公開設定 |

## API 一覧

ドメインごとに表を分ける。

- パスの `{userId}`、レスポンスのユーザーの `id`・`actor.id`、クエリの `actorUserId` は、外に見せるユーザー ID（[users](../db/tables/users.md).user_id）とする。DB の中だけで使う `users.id` は API に出さない。

### health（ヘルスチェック）

| API 名 | メソッド | 説明 | 認可ロール |
| --- | --- | --- | --- |
| [ヘルスチェック](health/get-health.md) | GET `/health` | backend が動いていて DB に接続できるかを返す | なし（認証不要） |

### auth（認証）

| API 名 | メソッド | 説明 | 認可ロール |
| --- | --- | --- | --- |
| [ログイン](auth/create-session.md) | POST `/sessions` | メールアドレスとパスワードで認証し、仮トークン（MFA が必要なとき）かセッショントークンを返す | なし（認証不要） |
| [ログアウト](auth/delete-current-session.md) | DELETE `/sessions/current` | 今のセッションを無効にする | admin、normal |
| [確認コードの検証](auth/create-mfa-verification.md) | POST `/mfa-verifications` | ログインの途中で確認コードを検証し、セッショントークンを返す | なし（仮トークンが必要） |
| [確認コードの再送](auth/create-mfa-code.md) | POST `/mfa-codes` | ログインの途中で確認コードを送り直す | なし（仮トークンが必要） |
| [パスワード再発行の申請](auth/create-password-reset-request.md) | POST `/password-reset-requests` | 再設定のリンクをメールで送る（登録の有無にかかわらず同じ応答） | なし（認証不要） |
| [パスワード再設定](auth/create-password-reset.md) | POST `/password-resets` | 再発行のトークンで新しいパスワードを設定する | なし（トークンが必要） |
| [招待の受諾（初回パスワード設定）](auth/create-invitation-acceptance.md) | POST `/invitation-acceptances` | 招待のトークンで初回のパスワードを設定する | なし（トークンが必要） |

### me（ログイン中のユーザー）

| API 名 | メソッド | 説明 | 認可ロール |
| --- | --- | --- | --- |
| [ログイン中のユーザーの取得](me/get-me.md) | GET `/me` | 本人の情報を返す | admin、normal（本人のみ） |
| [ユーザー名の変更（本人）](me/update-me.md) | PATCH `/me` | 本人のユーザー名を変える | admin、normal（本人のみ） |
| [アイコンの設定（本人）](me/update-my-avatar.md) | PUT `/me/avatar` | 本人のアイコンを設定する | admin、normal（本人のみ） |
| [アイコンの削除（本人）](me/delete-my-avatar.md) | DELETE `/me/avatar` | 本人のアイコンを削除する | admin、normal（本人のみ） |
| [パスワードの変更（本人）](me/update-my-password.md) | PUT `/me/password` | 現在のパスワードを確かめて、新しいパスワードに変える | admin、normal（本人のみ） |
| [MFA を有効にするための確認コードの送信（本人）](me/create-my-mfa-code.md) | POST `/me/mfa-codes` | MFA を有効にする前に確認コードを送る | admin、normal（本人のみ） |
| [MFA の切り替え（本人）](me/update-my-mfa.md) | PUT `/me/mfa` | MFA を有効・無効にする | admin、normal（本人のみ） |

### users（ユーザー管理）

| API 名 | メソッド | 説明 | 認可ロール |
| --- | --- | --- | --- |
| [ユーザーの一覧](users/list-users.md) | GET `/users` | ユーザーを検索・絞り込み・ページングして返す | admin |
| [ユーザーの登録](users/create-user.md) | POST `/users` | ユーザーを登録し、招待メールを送る | admin |
| [ユーザーの取得](users/get-user.md) | GET `/users/{userId}` | ユーザーの情報を返す | admin |
| [ユーザーの更新](users/update-user.md) | PATCH `/users/{userId}` | ユーザー名・メールアドレス・ロール・状態を変える | admin |
| [アイコンの取得](users/get-user-avatar.md) | GET `/users/{userId}/avatar` | ユーザーのアイコンの画像を返す | admin、normal |
| [招待の再送](users/create-user-invitation.md) | POST `/users/{userId}/invitations` | 招待中のユーザーに招待メールを送り直す | admin |
| [CSV での登録の確認](users/create-user-import-validation.md) | POST `/user-import-validations` | CSV で登録する行を確かめる（登録しない） | admin |
| [CSV での登録](users/create-user-import.md) | POST `/user-imports` | 行を確かめ直してから全員を登録し、招待メールを送る | admin |

### audit-logs（監査ログ）

| API 名 | メソッド | 説明 | 認可ロール |
| --- | --- | --- | --- |
| [監査ログの一覧](audit-logs/list-audit-logs.md) | GET `/audit-logs` | 監査ログを絞り込み・ページングして返す | admin |

### event-logs（イベントログ）

| API 名 | メソッド | 説明 | 認可ロール |
| --- | --- | --- | --- |
| [イベントログの一覧](event-logs/list-event-logs.md) | GET `/event-logs` | イベントログを絞り込み・ページングして返す | admin |

### settings（公開設定）

| API 名 | メソッド | 説明 | 認可ロール |
| --- | --- | --- | --- |
| [公開設定の取得](settings/get-public-settings.md) | GET `/public-settings` | MFA が必須かどうかなど、画面に必要な公開してよい設定を返す | なし（認証不要） |
