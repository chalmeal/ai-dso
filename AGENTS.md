# AGENTS.md

このリポジトリで作業する AI エージェント向けの共通ルールです。

## ドキュメント（README.md）の書き方

- README.md は、そのディレクトリの**全体像を把握するためのファイル**とする。
- 記載する内容は、ディレクトリの概要（目的・方針）と、配下のディレクトリ・ファイルの一覧および簡単な説明を基本とする。
- 手順・仕様・ルールなどの詳細は README.md に書かず、別のファイルやサブディレクトリに分けて README.md からリンクする。
- ディレクトリやファイルを追加・削除・移動したときは、同じディレクトリの README.md の一覧も更新する。

## コミット前セキュリティレビュー（必須）

- `git commit` の前に、必ず `/pre-commit-security-review` スキルでステージ済みの変更をレビューすること。
- レビューは `git add` で対象を明示的にステージしてから行う。`git commit -a` は使わない。
- レビュー後にステージ内容を変更した場合は、再レビューすること。
- Critical / High の指摘がある場合は合格にしない。判断に迷う場合は人間に確認する。
- `--no-verify`、`AIDSO_SKIP_SECURITY_REVIEW` などでレビューや hooks を回避しないこと。
- 仕組みの詳細: [ai-dso/methods/security/git/pre-commit-review.md](ai-dso/methods/security/git/pre-commit-review.md)
