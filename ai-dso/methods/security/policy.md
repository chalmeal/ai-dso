# セキュリティ方針

ai-dso がセキュリティ対策の根拠とする標準・ガイドラインと、それらに基づく基本方針をまとめます。
個別の仕組み（コミット前レビューなど）の詳細は、本ディレクトリ配下の各ドキュメントを参照してください。

## 参照する標準・ガイドライン

それぞれの原文を読み取り、実際のカテゴリ・観点・対策を [standards/](standards/README.md) 配下にまとめています。
本章ではその要点のみ示します。

| 標準 | 発行元 | 概要 | 主な活用場面 |
| --- | --- | --- | --- |
| [DevSecOps Guideline](standards/devsecops-guideline.md) | OWASP | DevSecOps パイプライン全体（People/Process/Governance）のプラクティス集 | CI/CD・開発プロセス全体の設計方針 |
| [ASVS 日本語版](standards/asvs.md)（v5.0） | OWASP（日本語訳） | アプリケーションセキュリティ検証標準。17章・約350要件、L1/L2/L3の3段階 | 要件定義・設計時のセキュリティ要件、受け入れ基準 |
| [OWASP Top 10](standards/owasp-top10.md)（2025年版） | OWASP | Web アプリケーションの代表的な脆弱性カテゴリ A01〜A10 | 実装・コードレビューのチェック観点のベース |
| [Top 10 CI/CD Security Risks](standards/cicd-top10.md) | Cider Security | CI/CD パイプライン自体が持つセキュリティリスク CICD-SEC-1〜10 | パイプライン・git hooks・権限設計の参考 |
| [OWASP GenAI LLM Top 10](standards/llm-top10.md)（2026年版） | OWASP | LLM／AIエージェントを使うアプリケーション特有のリスク LLM01〜LLM10 | AIエージェントが関わる実装・運用のチェック観点 |
| [安全なウェブサイトの作り方](standards/ipa-secure-website.md) | IPA | 実装者向けの脆弱性対策解説（11種類の脆弱性と根本的解決策） | 実装・コードレビューの具体的な対策の確認 |

いずれも外部団体が公開する標準であり、各リポジトリ・サイトのライセンス表記に従います。[standards/](standards/README.md) 配下の各ファイルは
原文の要約・引用に留めず、ai-dso としてどう活用するかの方針も記載しています。原文自体は各ファイル内のリンク先を参照してください。

## 基本方針

1. **要件・設計はASVSを基準にする**
   セキュリティ要件を個別に洗い出す代わりに、[ASVS](standards/asvs.md) の該当章を出発点にする。
   **L2までを [base-sec](../../../docs/security/base-sec/baseline.md) で必須**とし（すべての機能でL1、認証・個人情報・決済・管理者機能を持つアプリケーションはL2）、
   **L3を適用するかどうかは、プロジェクトごとに [pj-sec](../../../docs/security/pj-sec/README.md) で人間が判断する**。
2. **実装・レビューの観点はOWASP Top10とIPAガイドを基礎にする**
   コーディング・コードレビュー（[コミット前セキュリティレビュー](git/pre-commit-review.md) を含む）では、
   [OWASP Top10](standards/owasp-top10.md) の脆弱性カテゴリで該当有無を確認し、該当する場合は
   [IPA「安全なウェブサイトの作り方」](standards/ipa-secure-website.md) の具体的対策（根本的解決／保険的対策）を参照する。
3. **CI/CD・開発基盤はDevSecOpsGuidelineとCI/CD Top10を参照する**
   パイプライン設計（シークレット管理、最小権限、サプライチェーン、hooksの保護など）は
   [DevSecOpsGuideline](standards/devsecops-guideline.md) と [CI/CD Top10](standards/cicd-top10.md) に挙げられるリスクを踏まえて設計する。
4. **AIエージェントが関わる箇所はLLM Top10を観点に加える**
   プロンプトインジェクション、AIエージェントへの過剰な権限付与、LLM出力の無検証な実行・表示などは、
   人が書くコードとは別の観点として [LLM Top10](standards/llm-top10.md) を用いて、実装・レビュー・運用のそれぞれで確認する。
5. **最終判断は人間が行う**
   いずれの標準も機械的な合否基準ではなく、判断のための参照枠とする。
   Critical / High相当の指摘は合格にせず、判断に迷う場合は人間に確認する（[ai-dso 基本原則](../overview.md) を参照）。

## 開発ライフサイクルとの対応

[手法の全体像](../overview.md) のライフサイクルの各フェーズで、主に参照する標準は次のとおりです。

| フェーズ | 主に参照する標準 |
| --- | --- |
| 計画・要件定義 | ASVS |
| 設計 | ASVS |
| 実装 | OWASP Top10、IPA 安全なウェブサイトの作り方、（AI利用時）LLM Top10 |
| テスト・検証 | ASVS、OWASP Top10 |
| レビュー・承認 | OWASP Top10、IPA 安全なウェブサイトの作り方、LLM Top10 |
| リリース | DevSecOpsGuideline、CI/CD Top10 |
| 運用・監視 | DevSecOpsGuideline |

## 本リポジトリでの実装状況

- コミット前セキュリティレビュー（実装・レビュー段階）: [git/pre-commit-review.md](git/pre-commit-review.md)
- セキュリティ CI（シークレットスキャン、レビュー実施確認、base-sec 承認確認、ShellCheck、回帰テスト、ワークフロー解析、PR 本文のレビュー記載確認）: [ci/security-ci.md](ci/security-ci.md)
- AI エージェントの権限設定（機密ファイルの読み取り・強制 push・履歴の書き換え等の拒否）: [agent/claude-code.md](agent/claude-code.md)
- インシデント対応（脆弱性の報告、シークレット漏えい）: [incident/README.md](incident/README.md)、報告窓口は [SECURITY.md](../../../SECURITY.md)
- SAST・SCA・IaC スキャンなどアプリケーション・インフラ向けの CI、ASVSレベルに基づく受け入れ基準などは、`apps/`・`infra/` の整備に合わせて導入予定。
