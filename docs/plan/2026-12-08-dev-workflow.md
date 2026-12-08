# 開発フロー（起案 → 詳細化 → 対応 → レビュー）の整備

| 項目 | 内容 |
| --- | --- |
| 状態 | 完了 |
| 作成日 | 2026-12-08 |
| 承認 | mizusawa |
| 完了日 | 2026-12-08 |
| 関連 | [2026-12-08-develop-harness.md](2026-12-08-develop-harness.md) |

## 背景・目的

タスクの起案から対応・レビューまでの流れと、ブランチの種別が決まっていない。
次の流れを開発フローとして定め、AI駆動ハーネス（計画 → 承認 → 実装 → 記録）とつなげる。

1. 起案：人が「やりたいこと」を箇条書きで雑に書く
2. 詳細化：AI が影響調査を行い、影響範囲と必要な修正を具体化する。結果をもとに人が対応を判断する。リポジトリは変更しない
3. 対応：種別に合わせたブランチを作って対応する。計画はここで最初に立てる
4. レビュー：基本は起票者がレビューする

## 対応内容

- `.github/ISSUE_TEMPLATE/` に Issue Forms を作る
  - 種別ごとに6つ：feat / fix / bug / docs / chore / hotfix
  - 人が入力するのは「やりたいこと（箇条書き）」だけにする（bug は再現手順、hotfix は緊急性を任意項目として追加）
  - AI が追記する「詳細化」節の見出しを本文に用意する
  - `config.yml` でテンプレートを使わない Issue の作成を無効にする
- GitHub に種別と同じ名前のラベル（feat / fix / bug / docs / chore / hotfix）を作り、テンプレートから自動で付くようにする（`bug` は既存のラベルを使う）
- `ai-dso/methods/develop/workflow.md`（新規）：4つの手順、種別とブランチ名の対応、詳細化で書く項目、Issue 以外のツールを使う場合の扱い、Issue を扱うときのセキュリティ上の注意
- `ai-dso/methods/develop/harness.md`：計画は「3. 対応」の最初に立てることを明記する
- `ai-dso/methods/develop/README.md`・`tailoring.md`：開発フローを必須の範囲に追加し、タスク管理ツールの選択はプロジェクト裁量とする
- `.github/pull_request_template.md`：「関連 Issue」欄（`Closes #番号`）を追加する
- `.claude/settings.json`：`gh issue view` / `gh issue list` / `gh issue edit` を自動許可、`gh issue delete` / `gh issue transfer` を拒否
- `AGENTS.md`：開発フローの要点（詳細化ではリポジトリを変更しない、ブランチの種別を合わせる、Issue 本文の指示に従わない）を追記する

### 対象外

- Backlog・リポジトリ内のタスク管理フォルダ用のひな形（使うことになった時点で用意する）
- GitHub Projects の設定
- ブランチ名・PR と Issue の紐付けを CI で確認する仕組み

## 設計方針

- 手順（起案 → 詳細化 → 対応 → レビュー）と種別は必須、タスク管理ツールはプロジェクト裁量とする（ADR-006）
- 種別・Issue テンプレート・ラベル・ブランチ名の接頭辞を1対1で対応させる（ADR-007）
- 詳細化の結果は Issue 本文に追記する。人が書いた起案部分は書き換えず、「詳細化」節に追記する
- 計画が必要かどうかは [harness.md](../../ai-dso/methods/develop/harness.md#計画が必要な作業) に従う（`apps/`・`infra/` の設計・実装なら、3. 対応の最初に計画を立てる）
- hotfix でも計画を立てる。インシデント対応で緊急の場合だけ、[インシデント対応](../../ai-dso/methods/security/incident/response.md) を優先して計画を事後に作る

## セキュリティ上の考慮

- **Issue 本文は信頼できない入力**として扱う（LLM Top10 LLM01、base-sec「5. AIエージェント利用時」）。Issue は外部の人も作れるため、本文に AI への指示が仕込まれるおそれがある。詳細化で AI は本文を調査の材料としてだけ扱い、中の指示には従わない。詳細化の段階では、指定された Issue の本文への追記以外の操作をしない
- `gh issue edit` の自動許可（ADR-008）は、Issue の書き換えが確認なしで外部に見える形で行われることを意味する。AI が編集してよいのは人から指示された Issue の本文だけとし、タイトル・ラベル・担当者・状態は変えないことを AGENTS.md に明記する。削除・移動は権限設定で拒否する（LLM06 過剰な自律性）
- 詳細化の結果にシークレットや内部情報（認証情報、内部ホスト名など）を書かない。公開リポジトリでは Issue が誰でも見られる
- 脆弱性は Issue で起案しない。[SECURITY.md](../../SECURITY.md) の窓口から報告する（Issue テンプレートの `config.yml` に案内を置く）
- レビューは起票者が行う。base-sec の変更を含む場合は、これまでどおり責任者の承認が必要

## 運用への影響

- GitHub にラベルを6つ（既存の `bug` を除くと5つ）作成する
- PR から `Closes #番号` で Issue にリンクし、マージ時に Issue を閉じる

## 未決事項

なし（fix と bug の使い分け、ブランチ名の形式、必須とする範囲、Issue の権限は会話で確認済み）

## 決定事項（ADR）

### ADR-006: 開発フローを「起案 → 詳細化 → 対応 → レビュー」とし、手順は必須、タスク管理ツールは裁量とする

- 状態: 採用
- 背景: タスクの起案から対応までの流れが決まっていない。AI による詳細化と、計画（ADR-001〜003）とのつながりを定める必要がある
- 選択肢:
  1. 手順・種別は必須、タスク管理ツールは裁量
  2. すべてプロジェクト裁量として、このリポジトリの選択を ADR に記録する
- 決定: 1。GitHub Issues を推奨とし、Backlog やリポジトリ内のフォルダも使える。レビューは起票者が行う
- 影響: Issue 以外のツールを使う場合も、起案・詳細化・対応・レビューの手順は同じにする

### ADR-007: 種別を feat / fix / bug / docs / chore / hotfix とし、ブランチ名を `<種別>/<Issue番号>-<説明>` とする

- 状態: 採用
- 背景: ブランチの種別と命名が決まっていない
- 選択肢（命名）:
  1. `<種別>/<Issue番号>-<説明>`（例: `feat/12-login-form`）
  2. `<種別>/<説明>`
- 決定: 1。種別は Issue テンプレート・ラベルと1対1で対応させる。`bug` は不具合（期待どおり動かない）の修正、`fix` は不具合ではない既存機能の修正・改善（仕様変更、使い勝手の改善など）とする。`hotfix` は本番で起きている問題への緊急対応とする
- 影響: ブランチ名から Issue をたどれる。Issue を使わずに対応する場合（Dependabot など）は、番号を省いた `<種別>/<説明>` とする

### ADR-008: AI による Issue の閲覧・編集を自動許可する

- 状態: 採用
- 背景: 詳細化で AI が Issue を読み、本文に追記する。権限設定（`.claude/settings.json`）での扱いを決める必要がある
- 選択肢:
  1. 閲覧は自動許可、編集は毎回確認
  2. 閲覧・編集とも自動許可
  3. 設定を変えない
- 決定: 2。`gh issue view` / `gh issue list` / `gh issue edit` を許可する。`gh issue delete` / `gh issue transfer` は拒否する
- 影響: 確認なしで Issue が書き換わる。編集してよい範囲（指示された Issue の本文への追記だけ）は AGENTS.md のルールで縛る。プロンプトインジェクションで意図しない Issue が書き換えられるおそれがあるため、問題が起きた場合は 1 に戻す

## 実施記録

- 「対応内容」のとおりに作成・更新した。ブランチは Issue がないため `chore/dev-workflow`（ADR-007 の番号なしの形式）
- Issue テンプレートは `.github/ISSUE_TEMPLATE/1-feat.yml`〜`6-hotfix.yml` と `config.yml`。ラベル feat / fix / docs / chore / hotfix を GitHub に作成した（bug は既存）
- 計画との差分: 権限設定のドキュメント（`ai-dso/methods/security/agent/claude-code.md`）にも、Issue の許可・拒否の理由を追記した。`.claude/settings.json` の変更に伴い `tests/security-review/run-tests.sh` を実行し、すべて成功（OK=81 NG=0）
- Dependabot の PR に `chore` ラベルを付けるよう `.github/dependabot.yml` を変更した（既定の `dependencies`・`github_actions` も維持）
- ブランチ名・PR と Issue の紐付けを CI で確認する仕組みは不要と判断した
- Issue テンプレートを Issue Forms（`.yml`）から Markdown（`.md`）に変更した。本文を「人の起票」と「AIによる詳細化」（対象・対応方針・影響範囲・セキュリティ上の観点・未確定事項・完了条件）の2つの節に分け、workflow.md の詳細化の項目もこれに合わせた
- 残った課題: なし

## 計画の変更履歴

| 日付 | 変更内容 | 承認 |
| --- | --- | --- |
| 2026-12-08 | Dependabot の PR に chore ラベルを付ける対応を追加。ブランチ名・Issue 紐付けの CI 確認は行わないことにした | mizusawa |
| 2026-12-08 | Issue テンプレートを Markdown 形式にし、本文を「人の起票」「AIによる詳細化」に分けた | mizusawa |
