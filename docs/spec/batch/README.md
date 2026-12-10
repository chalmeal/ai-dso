# batch（バッチ設計）

バッチ処理の設計書を置くディレクトリです。1 バッチにつき 1 ファイルを作成します。
記載ルールは [conventions.md](conventions.md) を参照してください。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [conventions.md](conventions.md) | 記載ルール |
| [cleanup-expired-auth-data.md](cleanup-expired-auth-data.md) | 期限切れの認証データの削除 |

## バッチ一覧

| バッチ名 | 実行タイミング | 説明 | 実行権限 |
| --- | --- | --- | --- |
| [期限切れの認証データの削除](cleanup-expired-auth-data.md) | 毎日 3:00（JST） | 期限切れ・無効にしたセッション・トークン・確認コードを物理削除し、結果をイベントログに記録する | アプリ用の DB ユーザー（`app`） |
