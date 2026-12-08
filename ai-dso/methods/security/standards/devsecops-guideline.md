# OWASP DevSecOpsGuideline

出典: [OWASP/DevSecOpsGuideline](https://github.com/OWASP/DevSecOpsGuideline)（CC BY-SA 4.0、2025/2026改訂版）。
DevSecOpsパイプライン全体の実践知をまとめたガイドラインです。NIST SSDF、OWASP SAMM、OWASP DSOMM、SLSAとの整合を謳っています。

## 全体構成

**People（人）・Process（プロセス）・Governance（統治）** の3本柱で構成されます。

| 柱 | 内容 |
| --- | --- |
| People | セキュリティチャンピオン制度、役割分担、教育・トレーニング、セキュリティ文化の醸成 |
| Process | SDLCの各段階（Design → Develop → Build → Test → Release → Deploy → Operate）へのセキュリティ組み込み |
| Governance | コンプライアンス監査、Policy as Code、成熟度トラッキング、ASPM、AIガバナンス |

Processは次の7段階に分かれます（Plan/Codeではなく、この7段階が単位）。

| 段階 | 主な内容 |
| --- | --- |
| Design | 脅威モデリング、セキュア設計・要件定義 |
| Develop | pre-commit（シークレット検出・Lint・リポジトリ堅牢化）、IDE/AI支援開発、セキュアコードレビュー、開発環境・AIエージェント/MCPセキュリティ |
| Build | SAST、SCA（依存関係管理・Cooldownポリシー）、コンテナセキュリティ、IaCセキュリティ、Security Gate、サプライチェーンセキュリティ（SBOM・署名・来歴・CI/CDパイプラインセキュリティ） |
| Test | IAST、DAST、モバイル/APIセキュリティテスト、設定不備チェック、AI/LLMアプリケーションセキュリティテスト、Fuzzing |
| Release | リリース管理 |
| Deploy | デプロイ、Kubernetes/GitOpsでのシークレット管理 |
| Operate | クラウドネイティブセキュリティ、ログ・監視、ペネトレーションテスト、脆弱性管理、VDP/バグバウンティ、インシデント対応 |

パイプラインに組み込むべき基本要素として、シークレットスキャン・SCA・SAST・IaCスキャン・サプライチェーンセキュリティ・DAST・継続的スキャン・ポリシーアズコード・一元的なレポーティング（ASPM）・AI/LLMセキュリティが挙げられており、**小さく始めて段階的に自動化を増やすこと**、また **「CI/CDツール自体が攻撃対象領域を広げる」** ことへの注意が強調されています。

## 具体的プラクティス（本リポジトリに関連が深いもの）

### シークレット管理

- 検出は5層で行う: ① pre-commit（ローカル）、② CIでのPRごとのスキャンと週1回以上の全履歴スキャン（サーバ側ミラーで `--no-verify` 回避を防ぐ）、③ プラットフォームのpush保護、④ 履歴全体のスキャン、⑤ 公開漏えいの監視。
- インシデント対応は「まずローテーション→利用ログの監査→（必要なら）履歴のクリーニング→記録と通知」の順。
- **やってはいけないこと**: シークレットのハードコード、`.env` のステージ、イメージへの焼き込み、CI定義への平文環境変数、Slack/メール等での平文共有、長期間有効な認証情報をAIコーディングエージェントに渡すこと（スコープの狭い短命な認証情報を使う）。
- Vaultの利用、動的・短命なシークレット、CI/CDはOIDCワークロードIDを使い鍵を保存しない、ローテーション自動化、最小権限、環境ごとの認証情報分離を推奨。

### SAST

- 手法: パターン/AST（Semgrep, Bandit等）、データフロー/taint解析（CodeQL, Checkmarx等）、制御フロー解析、意味解析。
- 実行タイミング: IDE（即時）、pre-commit（変更ファイルのみ高速ルール）、PR（base差分、新規のHigh/Critical検出でブロック）、夜間フルスキャン。
- 誤検知対策の運用: まずレポートのみモードで2〜4週間ベースライン化 → サンプル50〜100件をレビュー → 誤検知率80%超のルールは理由付きで抑制 → 新規検出のみをゲート対象にする → ベースラインを段階的に削減 → 四半期ごとに再チューニング。目標値の例: チューニング後の誤検知率20%未満、Critical指摘のMTTR 7日未満。
- 検出結果はASPM/一元管理（DefectDojo, Dependency-Track等）に集約し、重複排除・担当者割当・SLA管理を行う。抑制コメント（`# nosec` 等）は台帳で管理する。

### CI/CDパイプラインセキュリティ

- 脅威モデルとして [CI/CD Top 10](cicd-top10.md) を用いる。
- `GITHUB_TOKEN` 等の権限は明示的に最小化（既定で読み取りのみ等）。クラウド認証情報はOIDCでの発行を使い、長期キーを保存しない。
- サードパーティのActionsはタグではなく **コミットSHAで固定** する（2025年3月の `tj-actions/changed-files` 侵害、2026年3月の `aquasecurity/trivy-action` タグ乗っ取りが実例として挙げられている）。Dependabot/Renovate等でピン留めを自動更新。
- ランナーの堅牢化: 使い捨て（ephemeral）ランナー、Egress制御（まず監査モードで観測し、その後ブロック）。
- フォーク/PRワークフローの保護: `pull_request_target` でフォークのコードをチェックアウトしつつシークレットを渡さない。`actions/checkout` では `persist-credentials: false`。`.github/workflows/` へのCODEOWNERS設定。
- パイプライン定義自体をコードとして保護: ブランチ保護、自己承認の禁止、新規コミットでの承認の失効、必須ステータスチェック、本番環境への承認ゲート。
- 共通化した再利用パイプラインもコミットSHAで固定し、OpenSSF Scorecard（目標スコア7.0超）やAllstarで継続的に測定する。

## ai-dso での位置づけ

- Developの一部（pre-commit層でのシークレット検出、コミット前のセキュアコードレビュー）は [コミット前セキュリティレビュー](../git/pre-commit-review.md) として実装済み。
- サーバ側の層として、[セキュリティ CI](../ci/security-ci.md) で PR ごとのシークレットスキャンと週1回の全履歴スキャン、手元の hooks の回避検出、ShellCheck、ワークフロー解析（actionlint・zizmor）を実装済み。ワークフローは上記の「CI/CDパイプラインセキュリティ」の各項目（SHA固定、最小権限、フォークPR保護、Dependabotの待機期間）を満たす。
- push保護（GitHub の Secret scanning）、ブランチ保護、CODEOWNERS は GitHub の設定で行う。
- Build／Test段階のアプリケーション向けの対策（SAST/SCA/IaCスキャン/DAST等）、Release/Deploy/Operate段階、Governance（ASPM・成熟度管理）は、`apps/`・`infra/` の整備に合わせて導入する。
