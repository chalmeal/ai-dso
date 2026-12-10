# api（API 設計）

API 設計書を置くディレクトリです。ドメインごとにディレクトリを分け、1 API につき 1 ファイルを作成します。
記載ルールは [conventions.md](conventions.md) を参照してください。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [conventions.md](conventions.md) | 記載ルール |
| [errors.md](errors.md) | 共通エラー定義 |
| [health/](health/) | ヘルスチェック |

## API 一覧

ドメインごとに表を分ける。

### health（ヘルスチェック）

| API 名 | メソッド | 説明 | 認可ロール |
| --- | --- | --- | --- |
| [ヘルスチェック](health/get-health.md) | GET `/health` | backend が動いていて DB に接続できるかを返す | なし（認証不要） |
