# CHANGELOG

ai-dso の版ごとの変更点です。取り込み先に配る変更（[.ai-dso/manifest.tsv](.ai-dso/manifest.tsv) の対象）を記録します。
版の規則と取り込みの手順は [既存のリポジトリへの導入と同期](ai-dso/methods/develop/adoption.md) を参照してください。

- 版は `vMAJOR.MINOR.PATCH`。タグは ai-dso の管理者が付けます。
- MAJOR の版には、取り込み先で必要な対応を「取り込み先での対応」に書きます。
- タグを付ける前の変更は「未リリース」に書き、タグを付けるときに版と日付の見出しに変えます。

## v1.1.0（2026-12-17）

### 追加

- 取り込み先の git hooks: `.githooks.local/` に置いた取り込み先の `pre-commit`・`commit-msg`・`pre-push` を、ai-dso のフックから実行する（`.githooks/pre-push` を追加）。ai-dso の検査・トレーラーは取り込み先のフックで回避・上書きできない。シンボリックリンク・実行権限のないフックは失敗にする（[取り込み先の git hooks](ai-dso/methods/develop/adoption.md#取り込み先の-git-hooks)）
- `scripts/setup.sh`: `.githooks.local/` があれば、そのフックに実行権限を付ける

### 変更

- `SECURITY.md`: 報告窓口を GitHub の Private vulnerability reporting に定め、窓口が使えない場合の直接連絡と、取り込み先での読み替えを追記
- base-sec（BS-PROC-05）: PR で人間が内容を確認する対象に、取り込み先の git hooks（`.githooks.local/`）を追加

### 取り込み先での対応

- `SECURITY.md`（adapt）: 必要に応じて、取り込み先のリポジトリの報告窓口を書く。
- base-sec（BS-PROC-05）: 人間が `sync.sh apply-base-sec` で取り込む。

## v1.0.0（2026-12-17）

最初の版です。取り込み先には、[初回導入](ai-dso/methods/develop/adoption.md#初回導入)の手順で導入します。

### 含まれるもの

- 開発手法: 開発フロー（起案 → 詳細化 → 対応 → レビュー）、AI駆動ハーネス（計画 → 承認 → 実装 → 記録）、ADR、プロジェクト裁量の範囲、設計原則（`ai-dso/methods/`）
- セキュリティ: セキュリティ方針と参照する標準、base-sec（ID 付きの共通基準）、pj-sec のひな形
- 仕組み: コミット前セキュリティレビュー（skill・git hooks・Claude Code hook）、プロンプトの認証情報検査、セキュリティ CI（#1〜#9）、PR のセキュリティレビュー記載確認
- 導入と同期: ファイルの分類（manifest）、`scripts/ai-dso-sync/`（`check`・`init`・`apply`・`apply-base-sec`・`fetch`）、`/ai-dso-sync` スキル、ai-dso-sync-check ワークフロー

### 取り込み先での対応

- 初回導入のため、[初回導入](ai-dso/methods/develop/adoption.md#初回導入)の手順に従う。
