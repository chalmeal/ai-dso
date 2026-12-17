# tests

リポジトリの仕組みに対するテストを置くディレクトリです。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [security-review/run-tests.sh](security-review/run-tests.sh) | セキュリティの仕組み（git hooks・Claude Code hook（コミット前レビュー、プロンプトの認証情報検査）・CI 用スクリプト）の回帰テスト。使い捨てのリポジトリで実行し、本リポジトリには触れない。CI（[セキュリティ CI](../ai-dso/methods/security/ci/security-ci.md) の #5）でも実行する |
| [ai-dso-sync/run-tests.sh](ai-dso-sync/run-tests.sh) | 取り込み先との同期の仕組み（`scripts/ai-dso-sync/` の `check`・`init`・`apply`・`apply-base-sec`・`fetch`）の回帰テスト。使い捨てのリポジトリで実行し、本リポジトリには触れない。CI（セキュリティ CI の #5）でも実行する |
