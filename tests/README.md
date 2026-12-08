# tests

リポジトリの仕組みに対するテストを置くディレクトリです。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [security-review/run-tests.sh](security-review/run-tests.sh) | セキュリティレビューの仕組み（git hooks・Claude Code hook・CI 用スクリプト）の回帰テスト。使い捨てのリポジトリで実行し、本リポジトリには触れない。CI（[セキュリティ CI](../ai-dso/methods/security/ci/security-ci.md) の #5）でも実行する |
