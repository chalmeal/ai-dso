# plan（計画と意思決定の記録）

設計・実装の前に立てる計画と、その中で行った意思決定（ADR）を置くディレクトリです。
計画を立て、承認を得て、実施した内容を記録する手順は [AI駆動ハーネス](../../ai-dso/methods/develop/harness.md)、
ADR の書き方は [ADR](../../ai-dso/methods/develop/adr.md) を参照してください。

- 計画はブランチごとのディレクトリにまとめる。ディレクトリ名は `YYYYMMDD_<ブランチ名>`（日付はそのブランチで最初の計画を作った日。ブランチ名の `/` は `-` に置き換える。例: `20261208_feat-apps-template`）。
- 1つの対応につき1ファイルを作る。1つのブランチで複数の計画を作ってよい。ファイル名は `<3桁の連番>-<内容を表す英小文字のハイフン区切り>.md`（連番はディレクトリごとに `001` から。例: `001-apps-template.md`）。
- ADR は計画ファイルの中に書く。番号はリポジトリ全体の通し番号とし、下の一覧に記載する。
- 計画を追加したとき、状態が変わったとき、ADR を追加・廃止したときは、下の一覧を更新する。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [_template.md](_template.md) | 計画のひな形 |
| `YYYYMMDD_<ブランチ名>/` | ブランチごとの計画（一覧は下の「計画の一覧」） |

## 計画の一覧

| 計画 | 状態 | 概要 | ADR |
| --- | --- | --- | --- |
| [20261208_chore-dev-workflow/001-develop-harness.md](20261208_chore-dev-workflow/001-develop-harness.md) | 完了 | develop 手法の整備（AI駆動ハーネスと必須範囲の定義） | ADR-001〜005 |
| [20261208_chore-dev-workflow/002-dev-workflow.md](20261208_chore-dev-workflow/002-dev-workflow.md) | 完了 | 開発フロー（起案 → 詳細化 → 対応 → レビュー）とブランチ種別の整備 | ADR-006〜008 |
| [20261208_feat-apps-template/001-plan-directory-layout.md](20261208_feat-apps-template/001-plan-directory-layout.md) | 完了 | 計画ファイルをブランチごとのディレクトリにまとめる | ADR-009 |
| [20261208_feat-apps-template/002-apps-template.md](20261208_feat-apps-template/002-apps-template.md) | 完了 | apps のテンプレートアプリケーション（backend: Hono + Prisma / web: Next.js）と devcontainer の作成 | ADR-010〜017（ADR-015 は廃止） |
| [20261208_feat-apps-template/003-app-base-features.md](20261208_feat-apps-template/003-app-base-features.md) | 完了 | テンプレートアプリケーションの基本機能（認証・個人設定・管理者設定）と画面の作成 | ADR-018〜024 |
| [20261208_feat-apps-template/004-user-csv-import.md](20261208_feat-apps-template/004-user-csv-import.md) | 完了 | CSV でのユーザーの一括登録 | ADR-025 |
| [20261208_feat-apps-template/005-theme-color.md](20261208_feat-apps-template/005-theme-color.md) | 完了 | テーマカラーを差し替えられるようにする | ADR-026 |
| [20261214_docs-base-sec-baseline/001-sast-sca-cache-control.md](20261214_docs-base-sec-baseline/001-sast-sca-cache-control.md) | 完了 | SAST・SCA の CI と Cache-Control の対応（base-sec BS-CICD-07・10、BS-WEB-05） | ADR-027 |
| [20261214_chore-ai-dso-sync/001-ai-dso-sync.md](20261214_chore-ai-dso-sync/001-ai-dso-sync.md) | 完了 | ai-dso の手法を既存のリポジトリに導入し、差分を同期する仕組み | ADR-028〜033 |
| [20261217_feat-18-local-git-hooks/001-local-git-hooks.md](20261217_feat-18-local-git-hooks/001-local-git-hooks.md) | 完了 | 取り込み先のリポジトリが独自の git hooks を持てるようにする（#18） | ADR-034〜035 |
