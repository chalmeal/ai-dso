# develop（開発）

AI駆動での要件定義・設計・実装・テストの進め方をまとめるディレクトリです。

## 方針

ai-dso の開発手法は、プロジェクトの特性に合わせて選んでよいものを基本とします。
ただし、次の部分は全プロジェクト共通の**必須**の手法とし、プロジェクトの判断では変えません。

| 区分 | 内容 | 自由度 |
| --- | --- | --- |
| 必須：開発フロー | 起案 → 詳細化 → 対応 → レビューの手順、種別（feat / fix / bug / docs / chore / hotfix）とブランチ名 | 手順・種別は固定。タスク管理ツール（GitHub Issues 推奨、Backlog など）は選べる |
| 必須：AI駆動ハーネス | 計画 → 承認 → 実装 → 記録の流れ、意思決定の記録（ADR） | 手順は固定。ひな形への項目の追加は可 |
| 必須：security | [セキュリティ方針](../security/policy.md)、[base-sec・pj-sec](../../../docs/security/README.md)、コミット前レビュー、セキュリティ CI | なし（必ず守る） |
| 必須：operation に関わる部分 | [operation](../operation/README.md) で定める、開発側が守る事項 | なし（operation の整備に合わせて追加） |
| プロジェクト裁量 | 上記以外（タスク管理ツール、開発プロセスの進め方、テスト方針、言語・フレームワークなど） | 自由。選んだ内容は ADR に記録する |

裁量の範囲と、security・operation の基準とプロジェクトが合わないときの手順は [tailoring.md](tailoring.md) を参照してください。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [workflow.md](workflow.md) | 開発フロー：起案 → 詳細化 → 対応 → レビューの手順、種別とブランチ名、Issue を扱うときのセキュリティ |
| [harness.md](harness.md) | AI駆動ハーネス：計画 → 承認 → 実装 → 記録の手順、承認とみなす条件、計画が必要な作業 |
| [adr.md](adr.md) | 意思決定の記録（ADR）：ADR にする決定の基準、書き方、置き換え方 |
| [tailoring.md](tailoring.md) | プロジェクト裁量の範囲と、security・operation の基準と合わないときの手順 |
| [adoption.md](adoption.md) | 既存のリポジトリへの導入（AI への指示例と AI が行う手順）と、ai-dso の更新の取り込み（同期）、版の規則 |
| [design-principles.md](design-principles.md) | 設計原則（Twelve-Factor App 由来）：設定の分離、バックエンドサービス、ログ、環境差分の最小化。実装パターンと確認観点（プロジェクト裁量） |

計画と ADR の置き場所は [docs/plan/](../../../docs/plan/README.md) です。
