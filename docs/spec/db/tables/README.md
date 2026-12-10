# tables（テーブルの設計書）

テーブルの設計書を置くディレクトリです。1 テーブルにつき 1 ファイルを作成し、ファイル名はテーブル名とします。
記載ルールは [db の conventions.md](../conventions.md)、テーブル間の関連は [ER 図](../er.md) を参照してください。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [users.md](users.md) | ユーザー（認証情報・ロール・状態・MFA の設定・アイコン） |
| [sessions.md](sessions.md) | ログインのセッション |
| [auth_tokens.md](auth_tokens.md) | 招待・パスワード再発行の使い捨てトークン |
| [mfa_challenges.md](mfa_challenges.md) | MFA の確認コード |
| [audit_logs.md](audit_logs.md) | 監査ログ（追記だけ） |
| [event_logs.md](event_logs.md) | イベントログ（バッチ・Webhook など） |
