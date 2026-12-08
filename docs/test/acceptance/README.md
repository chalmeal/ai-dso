# acceptance（システムテスト・受入テスト）

人が手動で実施するシステムテストと受入テストの、テスト仕様書と実施結果を置くディレクトリです。
テスト仕様書は AI が作成し、人間がレビューしてから実施します。記載ルールは [conventions.md](conventions.md) を参照してください。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [conventions.md](conventions.md) | 記載ルール（テスト仕様書の作り方、結果の記録方法） |
| [system/](system/README.md) | システムテスト仕様書（1 機能につき 1 ファイル） |
| [uat/](uat/README.md) | 受入テスト仕様書（1 業務シナリオにつき 1 ファイル） |
| [results/](results/README.md) | 実施結果（実施回ごとに 1 ファイル） |
