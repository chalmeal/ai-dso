# セキュリティ CI

手元の仕組み（[コミット前セキュリティレビュー](../git/pre-commit-review.md)、シークレット検出、base-sec の承認確認）は、
`--no-verify` や hooks 未設定の環境では素通りします。セキュリティ CI は、同じ確認を **GitHub 上の PR でも** 実行し、
手元での回避を検出します（[DevSecOpsGuideline](../standards/devsecops-guideline.md): サーバ側で同じ確認を行う）。

定義: [.github/workflows/security.yml](../../../../.github/workflows/security.yml)（#1〜#6）、[.github/workflows/pr-review-record.yml](../../../../.github/workflows/pr-review-record.yml)（#7）

## 実行タイミング

| タイミング | 実行するジョブ |
| --- | --- |
| PR の作成時、PR へのコミットの push 時 | すべて（#1 は PR で追加されたコミットのみをスキャン） |
| PR 本文の編集時 | #7 |
| master への push 時 | #1（全履歴）、#4、#5、#6 |
| 毎週月曜 9:00（日本時間） | 同上（#1 で全履歴を定期スキャン） |
| 手動（GitHub の Actions 画面から） | 同上 |

## ジョブ一覧

| # | ジョブ | 確認内容 | 失敗したときの対応 | 根拠 |
| --- | --- | --- | --- | --- |
| 1 | シークレットスキャン | gitleaks で PR のコミット（定期実行では全履歴）からシークレットを検出する | [シークレット漏えい時の対応](../incident/secret-leak.md)に従い、無効化（ローテーション）を先に行う | baseline §3、CICD-SEC-6 |
| 2 | コミット前レビューの実施確認 | PR の各コミットに `Security-Review` トレーラーがあるか確認する。ないコミットはエラー。`skipped`、レビュー後の内容変化（rebase など）、Dependabot のコミットは警告 | 該当コミットをレビューしてコミットし直す | baseline §1 |
| 3 | base-sec の承認確認 | PR の範囲で base-sec を変更している場合、変更したファイルの変更履歴に記入済みの行が追加されているか確認する | 変更者本人が変更履歴に記入する | base-sec 変更ルール |
| 4 | シェルスクリプトの静的解析 | ShellCheck で `*.sh` と `.githooks/` を解析する（設定: [.shellcheckrc](../../../../.shellcheckrc)） | 指摘を修正する | DevSecOps（SAST） |
| 5 | セキュリティの仕組みの回帰テスト | [tests/security-review/run-tests.sh](../../../../tests/security-review/run-tests.sh) で git hooks・Claude Code hook・CI 用スクリプトの動作を確認する | 仕組みの不具合を修正する | Top10 A10（フェイルクローズの維持） |
| 6 | ワークフロー定義の静的解析 | actionlint と zizmor でワークフローと Dependabot の設定を解析する | 指摘を修正する | CICD-SEC-4 |
| 7 | PR のセキュリティレビュー記載確認 | PR 本文に「## セキュリティレビュー」節があり、PR の各コミットのレビューのハッシュ（`Security-Review` の先頭12桁）が記載されているか確認する。トレーラーのないコミットは #2 で扱う | `scripts/security-review/pr-summary.sh` で生成し直して本文を更新する | 人による最終判断（PR）の材料 |

## CI 自体の安全設計

[CI/CD Top 10](../standards/cicd-top10.md) を踏まえ、次の方針でワークフローを書きます。ワークフローを変更するときも同じ方針に従います。

- **権限の最小化**: ワークフロー全体は `permissions: {}`、各ジョブは `contents: read` のみ。シークレットは使わない。
- **コミット SHA での固定**: `uses:` はタグではなくコミット SHA で指定し、[Dependabot](../../../../.github/dependabot.yml) で更新する（公開から7日間は待機）。
- **ツールの完全性検証**: gitleaks・actionlint はリリースのチェックサム、zizmor は PyPI のハッシュをワークフローに固定し、検証してから実行する。ShellCheck はランナーに同梱の版を使う。
- **信頼できない入力の扱い**: `pull_request_target` は使わない。`actions/checkout` は `persist-credentials: false`。PR の情報は `${{ }}` で `run:` に直接埋め込まず、環境変数で渡す。コミットメッセージはアノテーションに出力する前にエスケープする。

ツールの版を更新するときは、リリースが公開しているチェックサム（zizmor は PyPI の `manylinux_2_28_x86_64` の wheel のハッシュ）に合わせて、`env:` の版とハッシュを更新します。

## 手元での実行

```bash
tests/security-review/run-tests.sh                                   # #5 回帰テスト
base="$(git merge-base origin/master HEAD)"
scripts/security-review/ci-check-trailers.sh "$base" HEAD             # #2
scripts/security-review/base-sec-status.sh "$base" HEAD               # #3
scripts/security-review/pr-summary.sh origin/master HEAD > body.md
scripts/security-review/ci-check-pr-body.sh "$base" HEAD < body.md   # #7
```

## 限界と補完策

- **PR はワークフローやスクリプト自体を変更できる**: `pull_request` で実行される CI は PR 側の定義で動くため、PR でチェックを弱めることができる。
  `.github/`・`scripts/security-review/`・`.githooks/`・`.claude/hooks/` の変更には、CODEOWNERS による責任者のレビューを必須にする。
- **トレーラーと PR 本文は自己申告**: #2 は hooks を経たかを、#7 は本文にレビュー結果が記載されているかを確認するもので、レビューの中身が正しいかは検証できない（レビュー記録は各自の `.git` 内にあるため）。中身の妥当性は、PR 本文のレビュー結果をもとに PR での人のレビューで担保する。
- **base-sec は PR 単位で判定**: #3 は PR 全体の差分で判定する（手元の hooks はコミット単位）。承認者が本当に承認したかは、CODEOWNERS による責任者の PR 承認で担保する。
- **必須チェックにする**: CI の結果をマージの条件にするには、GitHub のブランチ保護で上記ジョブを必須のステータスチェックに設定する。
