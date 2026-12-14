# screen（画面設計）

画面設計書を置くディレクトリです。1 画面につき 1 ファイルを作成し、画面遷移図も 1 ファイルにまとめます。
記載ルールは [conventions.md](conventions.md) を参照してください。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [conventions.md](conventions.md) | 記載ルール |
| [transition.md](transition.md) | 画面遷移図 |
| [layout.md](layout.md) | ログイン後の共通レイアウト（トップバー・サイドバー）。1 画面 1 ファイルの例外として、全画面に共通する部品をまとめる |
| [login.md](login.md) | ログイン（`/login`） |
| [login-mfa.md](login-mfa.md) | 多要素認証（`/login/mfa`） |
| [password-forgot.md](password-forgot.md) | パスワード再発行の申請（`/password/forgot`） |
| [password-reset.md](password-reset.md) | パスワード再設定（`/password/reset`） |
| [password-setup.md](password-setup.md) | 初回パスワード設定（`/password/setup`） |
| [dashboard.md](dashboard.md) | ダッシュボード（`/dashboard`） |
| [settings-profile.md](settings-profile.md) | 個人設定 > 基本情報（`/settings/profile`） |
| [settings-security.md](settings-security.md) | 個人設定 > セキュリティ（`/settings/security`） |
| [release-list.md](release-list.md) | 個人設定 > リリース情報の一覧（`/settings/releases`） |
| [release-detail.md](release-detail.md) | 個人設定 > リリース情報の詳細（`/settings/releases/{slug}`） |
| [user-list.md](user-list.md) | 管理者設定 > ユーザーの一覧（`/admin/users`） |
| [user-create.md](user-create.md) | 管理者設定 > ユーザーの登録（`/admin/users/new`） |
| [user-import.md](user-import.md) | 管理者設定 > ユーザー登録の「CSV」タブ（`/admin/users/new`） |
| [user-edit.md](user-edit.md) | 管理者設定 > ユーザーの編集（`/admin/users/{userId}/edit`） |
| [audit-log-list.md](audit-log-list.md) | 管理者設定 > 監査ログ（`/admin/audit-logs`） |
| [event-log-list.md](event-log-list.md) | 管理者設定 > イベントログ（`/admin/event-logs`） |
