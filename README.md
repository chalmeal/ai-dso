# ai-dso

**AI + DevSecOps** — AI駆動開発とDevSecOpsの考え方を組み合わせた開発手法

## 概要

ai-dso は、AIエージェントを開発プロセスの中心的な担い手として活用しながら、
開発（Dev）・セキュリティ（Sec）・運用（Ops）を一体として回すための開発手法です。
**AIが速く作り、仕組みが継続的に検証し、人間が判断と責任を持つ**という役割分担によって、
スピードと安全性の両立を目指します。

背景・基本原則・開発ライフサイクルは [手法の全体像](ai-dso/methods/overview.md) を参照してください。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [ai-dso/](ai-dso/README.md) | 開発手法のドキュメント |
| [apps/](apps/README.md) | 手法を適用するアプリケーション |
| [infra/](infra/README.md) | インフラ定義（IaC） |
| [docs/](docs/README.md) | 補足ドキュメント（計画と意思決定の記録、セキュリティ基準） |
| [scripts/](scripts/) | セットアップ・セキュリティレビュー・同期用スクリプト（`setup.sh` でクローン後の初期設定、`setup-labels.sh` で GitHub のラベル作成、`ai-dso-sync/` で取り込み先との差分の検出・取り込み） |
| [tests/](tests/README.md) | リポジトリの仕組み（セキュリティレビュー、取り込み先との同期）のテスト |
| [.ai-dso/](.ai-dso/manifest.tsv) | 既存のリポジトリに配るファイルの一覧（`manifest.tsv`。詳細: [既存のリポジトリへの導入と同期](ai-dso/methods/develop/adoption.md)） |
| [.githooks/](.githooks/) | git hooks（コミット前のシークレット検出・セキュリティレビュー検証） |
| [.devcontainer/](.devcontainer/devcontainer.json) | 開発環境（devcontainer。開発用コンテナと PostgreSQL。詳細: [アプリケーション構成](docs/spec/architecture/application.md)） |
| [.github/](.github/) | GitHub Actions のセキュリティ CI、Issue・PR テンプレート、ラベルの定義（`labels.json`）、Dependabot 設定（詳細: [セキュリティ CI](ai-dso/methods/security/ci/security-ci.md)） |
| [.claude/](.claude/) | Claude Code の skill・hook・権限設定（詳細: [Claude Code の権限設定](ai-dso/methods/security/agent/claude-code.md)） |
| [.shellcheckrc](.shellcheckrc) | ShellCheck の設定 |
| [.semgrepignore](.semgrepignore) | Semgrep（セキュリティ CI の SAST）の対象外のファイル |
| [.gitignore](.gitignore) | コミット対象外のファイル（シークレット・認証情報ファイル等） |
| [CHANGELOG.md](CHANGELOG.md) | ai-dso の版ごとの変更点（取り込み先に配る変更） |
| [SECURITY.md](SECURITY.md) | 脆弱性・シークレット漏えいの報告窓口と対応方針 |
| [AGENTS.md](AGENTS.md) | AIエージェント向けの共通ルール |
| [CLAUDE.md](CLAUDE.md) | Claude Code 用設定（AGENTS.md を参照） |
| [LICENSE](LICENSE) | MIT License |

> クローン後は `scripts/setup.sh` を実行してください。コミット前のセキュリティレビューが必須になります
> （詳細: [コミット前セキュリティレビュー](ai-dso/methods/security/git/pre-commit-review.md)）。
>
> テンプレート・クローンから新しいリポジトリを作成した場合は、`scripts/setup-labels.sh` も1回実行してください。
> GitHub はラベルを引き継がないため、開発フローの種別ラベル（feat / fix / bug / docs / chore / hotfix など）を作成します。
>
> 既存のリポジトリに ai-dso を導入する場合と、導入後に ai-dso の更新を取り込む場合は、[既存のリポジトリへの導入と同期](ai-dso/methods/develop/adoption.md) を参照してください。
