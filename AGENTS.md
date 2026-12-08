# AGENTS.md

このリポジトリで作業する AI エージェント向けの共通ルールです。

## セキュリティ方針

- 要件定義・設計・実装・レビューのすべての工程は、[ai-dso/methods/security/policy.md](ai-dso/methods/security/policy.md) のセキュリティ方針に基づいて進めること。
- 要件定義・設計ではASVS、実装・レビューではOWASP Top10とIPA「安全なウェブサイトの作り方」、CI/CDではDevSecOpsGuidelineとCI/CD Top10、AIエージェントが関わる箇所ではLLM Top10を観点として用いる。各標準の具体的な内容は [ai-dso/methods/security/standards/](ai-dso/methods/security/standards/README.md) を参照。
- コミット前セキュリティレビューのチェック観点もこの方針に基づく（詳細は下記）。
- PR では [セキュリティ CI](ai-dso/methods/security/ci/security-ci.md) が同じ確認を行う。CI が失敗している PR はマージしないこと。ワークフローを変更するときは、同ドキュメントの「CI 自体の安全設計」に従うこと。
- Claude Code の権限設定（`.claude/settings.json` の `permissions`）で拒否された操作を、別のコマンドや経路で回避しないこと。詳細: [ai-dso/methods/security/agent/claude-code.md](ai-dso/methods/security/agent/claude-code.md)
- 脆弱性やシークレットの漏えいに気付いたら、作業を止めてユーザーに報告し、[インシデント対応](ai-dso/methods/security/incident/response.md)に従うこと。シークレットの値を会話・Issue・コミットに書かないこと。
- `scripts/security-review/`・`.githooks/`・`.claude/hooks/` を変更したら、`tests/security-review/run-tests.sh` を実行して仕組みが壊れていないことを確認すること。

## ドキュメント（README.md）の書き方

- README.md は、そのディレクトリの**全体像を把握するためのファイル**とする。
- 記載する内容は、ディレクトリの概要（目的・方針）と、配下のディレクトリ・ファイルの一覧および簡単な説明を基本とする。
- 手順・仕様・ルールなどの詳細は README.md に書かず、別のファイルやサブディレクトリに分けて README.md からリンクする。
- ディレクトリやファイルを追加・削除・移動したときは、同じディレクトリの README.md の一覧も更新する。

## コミット

- AI エージェントは自動でコミットしないこと。`git commit` は、ユーザーが明示的にコミットを指示したときだけ実行する。
- 「実装して」「対応して」「修正して」などの作業の依頼は、コミットの指示に含めない。作業が終わったら変更内容を報告し、コミットするかどうかをユーザーに確認する。
- 一度コミットを指示されても、それはその変更に限る。以降の変更は、改めて指示を受けてからコミットする。

## PR

- PR を作成するときは、`scripts/security-review/pr-summary.sh` の出力（各コミットのセキュリティレビュー結果）を PR 本文の「## セキュリティレビュー」節に必ず記載すること（[PR テンプレート](.github/pull_request_template.md)）。
- PR にコミットを追加したら、同じスクリプトで生成し直して PR 本文を更新すること。記載漏れはセキュリティ CI の #7 で失敗する。
- コミット前のセキュリティレビューの合否は AI に一任し、人間による最終判断は PR で行う。

## コミット前セキュリティレビュー（必須）

- `git commit` の前に、必ず `/pre-commit-security-review` スキルでステージ済みの変更をレビューすること。
- レビューは `git add` で対象を明示的にステージしてから行う。`git commit -a` は使わない。
- レビュー後にステージ内容を変更した場合は、再レビューすること。
- Critical / High の指摘がある場合は合格にしない。判断に迷う場合は人間に確認する。
- `--no-verify`、`AIDSO_SKIP_SECURITY_REVIEW` などでレビューや hooks を回避しないこと。
- `docs/security/base-sec/`（全プロジェクト共通のセキュリティ基準）の変更には、プロジェクト責任者の承認が必要。承認は、変更したドキュメント最下部の「変更履歴」表に、変更者本人が日付・変更者・承認者・変更内容を記入して示す。
- AI エージェントは変更履歴の変更者・承認者を記入・変更・削除しないこと（推測・代筆も禁止。シェルコマンド経由での書き換えも含む）。base-sec を変更したら、日付・変更内容だけを入れて変更者・承認者を空欄にした行を用意し、ユーザーに承認の有無を確認して記入を依頼すること。
- 仕組みの詳細: [ai-dso/methods/security/git/pre-commit-review.md](ai-dso/methods/security/git/pre-commit-review.md)
