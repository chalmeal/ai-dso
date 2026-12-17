# コミット前セキュリティレビュー

ai-dso では、**すべてのコミットの前にセキュリティレビューを必須**とします。
AI が生成した変更も人が書いた変更も、ステージされた差分をレビューし、合格したものだけがコミットできます。

## 仕組み

レビューの実施と強制を3つの層で行います。

| 層 | 実体 | 役割 |
| --- | --- | --- |
| Claude Code skill | [.claude/skills/pre-commit-security-review/SKILL.md](../../../../.claude/skills/pre-commit-security-review/SKILL.md) | ステージ済み差分をチェック観点に沿ってレビューし、合格なら記録する |
| Claude Code hook | [.claude/hooks/require-security-review.sh](../../../../.claude/hooks/require-security-review.sh)（[.claude/settings.json](../../../../.claude/settings.json) で登録） | Claude が `git commit` を実行する前に、レビュー済みかを検証して未実施なら拒否する。`--no-verify` や `-a` も拒否 |
| git hooks | [.githooks/pre-commit](../../../../.githooks/pre-commit)、[.githooks/commit-msg](../../../../.githooks/commit-msg) | 人・AIを問わず、コミット時にシークレット検出とレビュー済みの検証を行う。コミットに `Security-Review` トレーラーを付与する。取り込み先の独自のフック（`.githooks.local/`）は、`pre-commit` では ai-dso の検査に合格した後に、`commit-msg` ではトレーラーの付与の前に実行する（[取り込み先の git hooks](../../develop/adoption.md#取り込み先の-git-hooks)） |

```mermaid
flowchart LR
    A[変更を git add] --> B[セキュリティレビュー<br/>/pre-commit-security-review]
    B -->|不合格| C[修正して再ステージ]
    C --> B
    B -->|合格| D[レビュー記録<br/>.git/ai-dso/security-reviews/]
    D --> E[git commit]
    E --> F{pre-commit hook}
    F -->|シークレット検出 or 未レビュー| G[コミット中止]
    F -->|OK| H[コミット<br/>Security-Review トレーラー付与]
```

## レビュー記録

- レビュー結果は**ステージ内容のツリーハッシュ**（`git write-tree`）ごとに `.git/ai-dso/security-reviews/<hash>.md` に保存されます。
- ステージ内容が1バイトでも変われば、ハッシュが変わるため再レビューが必要になります。
- 記録は `.git` 配下のためリポジトリにはコミットされません。コミットには `Security-Review: <hash>` トレーラーが残り、どの内容がレビューされたかを追跡できます。
- Claude Code 上では、合格の記録（`scripts/security-review/record.sh`）を自動許可しています。コミット前のレビューは AI に一任し、人間による最終判断は PR で行います（下記「PR への記載」）。
- レビュー記録（`.git/ai-dso/` 配下）を AI エージェントが Write / Edit で直接作成・編集することは Claude Code hook で拒否します。

## PR への記載

レビュー記録は各自の `.git` 内にしかないため、PR 本文にレビュー結果を記載して、PR でのレビューの材料にします。

```bash
scripts/security-review/pr-summary.sh            # origin/master..HEAD の各コミットのレビュー結果を Markdown で出力
```

- 出力を PR 本文の「## セキュリティレビュー」節に記載します（[PR テンプレート](../../../../.github/pull_request_template.md)）。
- PR にコミットを追加したら、生成し直して本文を更新します。
- 記載漏れは [セキュリティ CI](../ci/security-ci.md) の #7 が検出します。

## base-sec 変更の承認

[docs/security/base-sec/](../../../../docs/security/base-sec/README.md)（全プロジェクト共通のセキュリティ基準）は、プロジェクト責任者の承認がない限り変更できません。
承認は、変更したドキュメント最下部の「変更履歴」表に、**変更者本人が**今回の変更の行を記入することで示します。

| 日付 | 変更者 | 承認者 | 変更内容 |
| --- | --- | --- | --- |
| 2026-12-24 | 変更者の名前 | 責任者の名前 | 何をなぜ変えたか |

- 今回の変更で追加・更新された行に、日付（`YYYY-MM-DD`）・変更者・承認者・変更内容が**すべて記入されていれば承認済み**とみなします。
- 変更したファイルごとに記入が必要です。ファイルの削除や Markdown 以外のファイルの変更は、`docs/security/base-sec/README.md` の変更履歴に記入します。
- **変更者・承認者は AI エージェントが記入しません。** 日付・変更内容だけを入れ、変更者・承認者を空欄にした行は AI が用意してかまいません。

| 層 | 動作 |
| --- | --- |
| Claude Code skill | base-sec の変更を検知すると、レビューを進める前にユーザーへ責任者の承認有無を確認し、未記入なら変更履歴への記入を依頼する。記入されるまで合格を記録しない |
| Claude Code hook | 記入のない base-sec 変更のコミットを拒否する。AI エージェントが Write / Edit で変更履歴の変更者・承認者を記入・変更・削除することを拒否する |
| git hooks | 記入のない base-sec 変更のコミットを中止する（緊急時スキップの対象外）。記入済みならコミットに `Base-Sec-Approved-By: <承認者>` トレーラーを付与する |

記入状況は次のコマンドで確認できます。

```bash
scripts/security-review/base-sec-status.sh   # 終了コード: 0 = 変更なし または 承認済み / 1 = 未承認
```

- 変更履歴の記入はステージ内容の一部なので、記入後に再ステージし、その内容でセキュリティレビューを実施します。
- 人間が `--no-verify` などで手元の確認を回避しても、PR の [セキュリティ CI](../ci/security-ci.md)（#2・#3）で検出します。
- 承認者が本当に承認したかは、仕組みでは確認できません（記入内容を信頼します）。また、AI がシェルコマンド経由でファイルを書き換えることまでは防げません。リモートでは CODEOWNERS とブランチ保護で `docs/security/base-sec/` の変更に責任者のレビューを必須にすることを推奨します。

## セットアップ

クローン後に1回実行します。

```bash
scripts/setup.sh
```

`core.hooksPath` を `.githooks` に設定します。シークレット検出の精度を上げるため、[gitleaks](https://github.com/gitleaks/gitleaks) の導入を推奨します（未導入の場合は簡易パターンで検出します）。

## 使い方

**Claude Code で開発する場合**

1. 変更を `git add` でステージする
2. `/pre-commit-security-review` を実行する（「コミットして」と依頼した場合も自動で実行されます）
3. 合格を記録する際の承認プロンプトで内容を確認して承認する
4. `git commit`

**ターミナルから手動でコミットする場合**

```bash
git add <files>
scripts/security-review/run.sh   # Claude Code を非対話モードで呼び出してレビュー
git commit -m "..."
```

## チェック観点

シークレット、インジェクション、認証・認可、暗号・通信、入力・データ処理、機密情報の露出、依存関係、
インフラ設定（IaC）、CI/CD、AI 特有のリスク（プロンプトインジェクション、LLM 出力の無検証な利用など）。
詳細と判定基準はスキル定義を参照してください。

| 重大度 | 判定 |
| --- | --- |
| Critical / High | 不合格 |
| Medium | 原則不合格（妥当な理由があり人間が承認した場合のみ合格） |
| Low / Info | 合格（レポートに記載） |

## 緊急時のスキップ

障害対応などでどうしてもレビューできない場合に限り、**人間の判断で**スキップできます。

```bash
AIDSO_SKIP_SECURITY_REVIEW="障害対応 #123" git commit -m "..."
```

- 理由は必須で、`.git/ai-dso/skip.log` に記録され、コミットには `Security-Review: skipped` が付きます。
- 事後に必ずレビューを実施してください。
- AI エージェントによるスキップは Claude Code hook で禁止しています。
- base-sec 変更の承認確認はスキップの対象外です。
