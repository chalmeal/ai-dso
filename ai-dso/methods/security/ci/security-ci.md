# セキュリティ CI

手元の仕組み（[コミット前セキュリティレビュー](../git/pre-commit-review.md)、シークレット検出、base-sec の承認確認）は、
`--no-verify` や hooks 未設定の環境では素通りします。セキュリティ CI は、同じ確認を **GitHub 上の PR でも** 実行し、
手元での回避を検出します（[DevSecOpsGuideline](../standards/devsecops-guideline.md): サーバ側で同じ確認を行う）。

定義: [.github/workflows/security.yml](../../../../.github/workflows/security.yml)（#1〜#6、#8、#9）、[.github/workflows/pr-review-record.yml](../../../../.github/workflows/pr-review-record.yml)（#7）。
取り込み先で ai-dso との差分を確認するワークフローは、[取り込み先での ai-dso との差分の確認](#取り込み先での-ai-dso-との差分の確認)を参照してください。

## 実行タイミング

| タイミング | 実行するジョブ |
| --- | --- |
| PR の作成時、PR へのコミットの push 時 | すべて（#1 は PR で追加されたコミットのみ、#9 は PR で新たに検出された指摘のみを対象にする） |
| PR 本文の編集時 | #7 |
| master への push 時 | #1（全履歴）、#4、#5、#6、#8、#9（全体） |
| 毎週月曜 9:00（日本時間） | 同上（#1 で全履歴、#8 で新しく公開された脆弱性を定期スキャン） |
| 手動（GitHub の Actions 画面から） | 同上 |

## ジョブ一覧

| # | ジョブ | 確認内容 | 失敗したときの対応 | 根拠 |
| --- | --- | --- | --- | --- |
| 1 | シークレットスキャン | gitleaks で PR のコミット（定期実行では全履歴）からシークレットを検出する | [シークレット漏えい時の対応](../incident/secret-leak.md)に従い、無効化（ローテーション）を先に行う | baseline §3、CICD-SEC-6 |
| 2 | コミット前レビューの実施確認 | PR の各コミットに `Security-Review` トレーラーがあるか確認する。ないコミットはエラー。`skipped`、レビュー後の内容変化（rebase など）、Dependabot のコミットは警告 | 該当コミットをレビューしてコミットし直す | baseline §1 |
| 3 | base-sec の承認確認 | PR の範囲で base-sec を変更している場合、変更したファイルの変更履歴に記入済みの行が追加されているか確認する | 変更者本人が変更履歴に記入する | base-sec 変更ルール |
| 4 | シェルスクリプトの静的解析 | ShellCheck で `*.sh` と `.githooks/` を解析する（設定: [.shellcheckrc](../../../../.shellcheckrc)） | 指摘を修正する | DevSecOps（SAST） |
| 5 | セキュリティの仕組みの回帰テスト | [tests/security-review/run-tests.sh](../../../../tests/security-review/run-tests.sh) で git hooks・Claude Code hook・CI 用スクリプトの動作を、[tests/ai-dso-sync/run-tests.sh](../../../../tests/ai-dso-sync/run-tests.sh) で取り込み先との同期の仕組み（base-sec を AI が取り込めないこと、タグの付け替えの検出を含む）の動作を確認する | 仕組みの不具合を修正する | Top10 A10（フェイルクローズの維持） |
| 6 | ワークフロー定義の静的解析 | actionlint と zizmor でワークフローと Dependabot の設定を解析する | 指摘を修正する | CICD-SEC-4 |
| 7 | PR のセキュリティレビュー記載確認 | PR 本文に「## セキュリティレビュー」節があり、PR の各コミットのレビューのハッシュ（`Security-Review` の先頭12桁）が記載されているか確認する。トレーラーのないコミットは #2 で扱う | `scripts/security-review/pr-summary.sh` で生成し直して本文を更新する | 人による最終判断（PR）の材料 |
| 8 | 依存パッケージの脆弱性スキャン（SCA） | `apps/` で `pnpm audit --audit-level=high` を実行し、High 以上の既知の脆弱性があれば失敗する | 修正版に更新する。親のパッケージが固定している場合は `pnpm-workspace.yaml` の `overrides` で上げ、理由を書く。期限は[インシデント対応](../incident/response.md)の重大度に従う | base-sec BS-CICD-07、Top10 A03 |
| 9 | 静的解析（SAST） | Semgrep CE で `apps/` を解析し、重大度 `ERROR` の指摘があれば失敗する。PR では PR のベースとの差分（`--baseline-commit`）で、新たに検出された指摘だけを対象にする。ルールは Semgrep Registry の `p/javascript`・`p/typescript`・`p/react`・`p/nodejsscan`。ただし、ハードコードされた秘密情報のルール（`ajinabraham.njsscan.generic.hardcoded_secrets.node_secret`・`node_password`）は、変数名で判定するため誤検知が多く、#1 と役割が重なるので除外する。対象外は [.semgrepignore](../../../../.semgrepignore) | 指摘を修正する。誤検知の場合は、該当行に `// nosemgrep: <ルール ID> -- <理由>` を付け、PR で理由を確認する | base-sec BS-CICD-10、[ADR-027](../../../../docs/plan/20261214_docs-base-sec-baseline/001-sast-sca-cache-control.md#adr-027-sast-に-semgrep-ce-を使い公式のコンテナイメージをダイジェストで固定して実行する) |

## CI 自体の安全設計

[CI/CD Top 10](../standards/cicd-top10.md) を踏まえ、次の方針でワークフローを書きます。ワークフローを変更するときも同じ方針に従います。

- **権限の最小化**: ワークフロー全体は `permissions: {}`、各ジョブは `contents: read` のみ。シークレットは使わない。
- **コミット SHA での固定**: `uses:` はタグではなくコミット SHA で指定し、[Dependabot](../../../../.github/dependabot.yml) で更新する（公開から7日間は待機）。
- **ツールの完全性検証**: gitleaks・actionlint はリリースのチェックサム、zizmor は PyPI のハッシュをワークフローに固定し、検証してから実行する。Semgrep は公式のコンテナイメージをダイジェストで固定する。pnpm は `apps/package.json` の `packageManager` の版とハッシュで、corepack が検証する。ShellCheck はランナーに同梱の版を使う。
- **キャッシュを使わない**: `actions/setup-node` の依存キャッシュは使わない（キャッシュの汚染を避ける）。
- **コンテナに認証情報を渡さない**: Semgrep のコンテナにはトークン・シークレットを渡さず、Semgrep にログインしない。利用状況の送信も止める（`--metrics=off`）。
- **信頼できない入力の扱い**: `pull_request_target` は使わない。`actions/checkout` は `persist-credentials: false`。PR の情報は `${{ }}` で `run:` に直接埋め込まず、環境変数で渡す。コミットメッセージはアノテーションに出力する前にエスケープする。

ツールの版を更新するときは、リリースが公開しているチェックサム（zizmor は PyPI の `manylinux_2_28_x86_64` の wheel のハッシュ）に合わせて、`env:` の版とハッシュを更新します。
公開から7日未満の版は使いません（Dependabot の cooldown と同じ）。

| ツール | 更新する値 | 値の取得元 |
| --- | --- | --- |
| Semgrep | `env:` の `SEMGREP_IMAGE`（`semgrep/semgrep:<版>@sha256:<ダイジェスト>`） | Docker Hub の `semgrep/semgrep` のタグのダイジェスト（マルチアーキテクチャのマニフェストのもの） |
| pnpm | `apps/package.json` の `packageManager`（`pnpm@<版>+sha512.<16進のハッシュ>`） | `npm view pnpm@<版> dist.integrity` の値（base64）を16進に変換したもの |
| actions/setup-node | `uses:` のコミット SHA | Dependabot が更新する |

## 手元での実行

```bash
tests/security-review/run-tests.sh                                   # #5 回帰テスト
tests/ai-dso-sync/run-tests.sh                                       # #5 回帰テスト（同期の仕組み）
base="$(git merge-base origin/master HEAD)"
scripts/security-review/ci-check-trailers.sh "$base" HEAD             # #2
scripts/security-review/base-sec-status.sh "$base" HEAD               # #3
scripts/security-review/pr-summary.sh origin/master HEAD > body.md
scripts/security-review/ci-check-pr-body.sh "$base" HEAD < body.md   # #7
(cd apps && pnpm audit --audit-level=high)                            # #8
docker run --rm -v "$PWD:/src" -w /src semgrep/semgrep:<版>@sha256:<ダイジェスト> \
  semgrep scan --metrics=off --error --severity=ERROR \
  --config=p/javascript --config=p/typescript --config=p/react --config=p/nodejsscan \
  --exclude-rule=ajinabraham.njsscan.generic.hardcoded_secrets.node_secret \
  --exclude-rule=ajinabraham.njsscan.generic.hardcoded_secrets.node_password apps   # #9（Docker が使える環境で）
```

## 取り込み先での ai-dso との差分の確認

定義: [.github/workflows/ai-dso-sync-check.yml](../../../../.github/workflows/ai-dso-sync-check.yml)

ai-dso を導入したリポジトリ（取り込み先）で、ai-dso から取り込んだファイルが、取り込んだ版と一致しているかを確認します
（[既存のリポジトリへの導入と同期](../../develop/adoption.md)）。`.ai-dso/lock` がないリポジトリ（ai-dso 自身）では何もしません。

| タイミング | 確認内容 |
| --- | --- |
| PR の作成時、PR へのコミットの push 時 | `sync` のファイルの改変・余分なファイル、`sync`・`adapt` のファイルの配置漏れ（`sync.sh check`） |
| 毎週月曜 9:00（日本時間）、手動 | 上記に加えて、ai-dso の新しい版の有無 |

- 問題があればジョブを失敗させ、結果をジョブのサマリーに書きます。Issue は起票しません（権限は `contents: read` だけ）。
- ai-dso はトークンなしで取得します（[ADR-032](../../../../docs/plan/20261214_chore-ai-dso-sync/001-ai-dso-sync.md#adr-032-ai-dso-が-private-の間は取り込み先の-ci-に-ai-dso-を読むトークンを置かない)）。ai-dso が private の間は取得に失敗するため、取り込み先では public になってから有効にします。
- 取得した ai-dso のファイルは比較・コピーするだけで、実行しません。取得したタグが `.ai-dso/lock` のコミット SHA と違えば失敗します（タグの付け替えの検出）。

## 限界と補完策

- **PR はワークフローやスクリプト自体を変更できる**: `pull_request` で実行される CI は PR 側の定義で動くため、PR でチェックを弱めることができる。
  `.github/`・`scripts/security-review/`・`.githooks/`・`.claude/hooks/` の変更には、CODEOWNERS による責任者のレビューを必須にする。
- **トレーラーと PR 本文は自己申告**: #2 は hooks を経たかを、#7 は本文にレビュー結果が記載されているかを確認するもので、レビューの中身が正しいかは検証できない（レビュー記録は各自の `.git` 内にあるため）。中身の妥当性は、PR 本文のレビュー結果をもとに PR での人のレビューで担保する。
- **base-sec は PR 単位で判定**: #3 は PR 全体の差分で判定する（手元の hooks はコミット単位）。承認者が本当に承認したかは、CODEOWNERS による責任者の PR 承認で担保する。
- **ルールは Registry から取得する（#9）**: ルールの更新で検出結果が変わることがある。PR は差分で判定するため、無関係の PR が止まることは少ない。既存のコードへの新しい指摘は、master への push・定期実行の全体解析で検出する。
- **pnpm の完全性の範囲（#8）**: corepack が検証するのは npm から取得する pnpm のパッケージまで。pnpm がその後に取得するプラットフォーム別のバイナリは、pnpm 自身の仕組みに依存する。
- **必須チェックにする**: CI の結果をマージの条件にするには、GitHub のブランチ保護で上記ジョブを必須のステータスチェックに設定する。
