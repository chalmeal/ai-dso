# spec（設計書）

システムの各種設計書を置くディレクトリです。設計の観点ごとにディレクトリを分けます。

- 各設計書のディレクトリには、必ず `conventions.md`（その設計書の記載ルール）を置く。設計書を書くときはこれに従う。
- 設計書のディレクトリを追加するときは、`README.md` と `conventions.md` をあわせて作成する。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [architecture/](architecture/README.md) | システム構成の設計（AWS などのインフラ面） |
| [feature/](feature/README.md) | 機能設計（システムにどんな機能があるか、何ができるか） |
| [api/](api/README.md) | API 設計（ドメインごとにディレクトリを分け、1 API につき 1 ファイル） |
| [batch/](batch/README.md) | バッチ設計（1 バッチにつき 1 ファイル） |
| [db/](db/README.md) | DB 設計（テーブルの設計書は `tables/` に 1 テーブルにつき 1 ファイル、ER 図は Markdown で 1 ファイル） |
| [screen/](screen/README.md) | 画面設計（1 画面につき 1 ファイル、画面遷移図も 1 ファイル） |
