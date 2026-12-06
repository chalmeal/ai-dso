# コミット前セキュリティレビュー

ai-dso では、**すべてのコミットの前にセキュリティレビューを必須**とします。
AI が生成した変更も人が書いた変更も、ステージされた差分をレビューし、合格したものだけがコミットできます。

## 仕組み

レビューの実施と強制を3つの層で行います。

| 層 | 実体 | 役割 |
| --- | --- | --- |
| Claude Code skill | [.claude/skills/pre-commit-security-review/SKILL.md](../../../../.claude/skills/pre-commit-security-review/SKILL.md) | ステージ済み差分をチェック観点に沿ってレビューし、合格なら記録する |
| Claude Code hook | [.claude/hooks/require-security-review.sh](../../../../.claude/hooks/require-security-review.sh)（[.claude/settings.json](../../../../.claude/settings.json) で登録） | Claude が `git commit` を実行する前に、レビュー済みかを検証して未実施なら拒否する。`--no-verify` や `-a` も拒否 |
| git hooks | [.githooks/pre-commit](../../../../.githooks/pre-commit)、[.githooks/commit-msg](../../../../.githooks/commit-msg) | 人・AIを問わず、コミット時にシークレット検出とレビュー済みの検証を行う。コミットに `Security-Review` トレーラーを付与する |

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
- Claude Code 上では、合格の記録（`scripts/security-review/record.sh`）を自動許可していません。記録のたびに人間が承認します。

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
