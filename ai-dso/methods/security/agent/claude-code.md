# Claude Code の権限設定

Claude Code がこのリポジトリで行える操作を、プロジェクトの設定（[.claude/settings.json](../../../../.claude/settings.json) の `permissions`）で制限します。
[base-sec](../../../../docs/security/base-sec/baseline.md) §5（AI エージェントに広範な認証情報を渡さない）と、
[LLM Top10](../standards/llm-top10.md) の LLM02・LLM06 に基づきます。

コミット前セキュリティレビューの強制（hooks）は [pre-commit-review.md](../git/pre-commit-review.md) を参照してください。

## 設定内容

### 拒否（deny）: 実行させない操作

| 対象 | 設定 | 理由 |
| --- | --- | --- |
| リポジトリ内の機密ファイルの読み取り | `.env`・`.env.*`、秘密鍵・証明書（`*.pem`、`*.key` 等）、パッケージレジストリの認証情報（`.npmrc` 等）、`credentials.json`、Terraform の state など | 読み取った内容は AI サービスの提供元に送られる（LLM02）。[.gitignore](../../../../.gitignore) の対象と揃えている |
| ホームディレクトリの認証情報の読み取り | `~/.ssh`、`~/.aws`、`~/.azure`、`~/.config/gcloud`、`~/.config/gh`、`~/.kube`、`~/.docker/config.json`、`~/.gnupg` | 開発者個人の広範な権限を持つ認証情報をエージェントに渡さない（base-sec §5） |
| 強制 push | `git push --force`・`-f`・`--force-with-lease` | 履歴の消失・改ざんを防ぐ。履歴の書き換えは人間が判断する |
| 履歴の書き換え | `git filter-repo`、`git filter-branch` | 同上（[シークレット漏えい時の対応](../incident/secret-leak.md)では、人間が承認して実行する） |
| 標準入力からのシェル実行 | `sh`・`bash`・`zsh` を引数なしで実行（`curl ... \| sh` のパイプ先） | ダウンロードした内容の無検証な実行を防ぐ（LLM05、サプライチェーン） |
| Issue の削除・移動 | `gh issue delete`、`gh issue transfer` | Issue の編集を自動許可しているため、取り返しのつかない操作は実行させない（LLM06） |
| 権限確認の省略モード | `disableBypassPermissionsMode: "disable"` | `--dangerously-skip-permissions` 等で、すべての確認を省略させない |

読み取りの拒否は、Read ツールに加えて Grep・Glob・編集系ツール、`cat` などの読み取りコマンドにも適用されます。

`.env.example` など値を含まないサンプルも、ファイル名の規則上読み取りが拒否されます。
サンプルの内容をエージェントに伝える必要がある場合は、人間が会話に貼り付けてください。

### 許可（allow）: 確認なしで実行する操作

| 対象 | 理由 |
| --- | --- |
| `git add`・`git commit`・`git push` | コミット前のセキュリティレビューは AI に一任し、人間による最終判断は PR で行うため。強制 push は上記の拒否が優先される |
| `scripts/security-review/record.sh` | 同上。レビュー結果は PR 本文に記載し、PR で人間が確認する（[pre-commit-review.md](../git/pre-commit-review.md)） |
| `scripts/security-review/pr-summary.sh`、`gh pr create`・`edit`・`view`・`checks` | PR 本文へのレビュー結果の記載と、CI 結果の確認のため |
| `gh issue view`・`list`・`edit` | [開発フロー](../../develop/workflow.md)の詳細化で、AI が Issue を調査し本文に追記するため（[ADR-008](../../../../docs/plan/20261208_chore-dev-workflow/002-dev-workflow.md#adr-008-ai-による-issue-の閲覧編集を自動許可する)）。編集してよい範囲（指示された Issue の本文への追記だけ）は [AGENTS.md](../../../../AGENTS.md) のルールで担保する |

コミットするのは、ユーザーが明示的に指示したときだけです（[AGENTS.md](../../../../AGENTS.md)）。この点は設定ではなくルールで担保しています。

### 確認（ask）: 実行のたびに人間が確認する操作

| 対象 | 理由 |
| --- | --- |
| `curl`・`wget` | 外部への送信（情報の持ち出し、LLM02）と、外部からの取得（無検証なコードの取り込み）の経路になるため |

### プロンプトの認証情報検査

開発者がチャットに入力したプロンプトに認証情報と思われる文字列が含まれる場合、AI に送信する前に止めて警告します
（[.claude/hooks/block-secrets-in-prompt.sh](../../../../.claude/hooks/block-secrets-in-prompt.sh)、UserPromptSubmit hook）。

- 止めたプロンプトは AI に送られず、会話にも残りません。警告には検出した値を表示しません。
- 検出するのは形式の決まった認証情報です（AWS アクセスキー、GitHub・Slack・Anthropic・OpenAI・Google の API キー・トークン、PEM 形式・PGP の秘密鍵のヘッダ行）。
  パターンはコミット前のシークレット検出と共通です（`scripts/security-review/lib.sh` の `AIDSO_SECRET_PATTERNS`）。
- 止められた場合は、値を伏せるかダミーの値に置き換えて送り直します。検査を回避する手段は設けていません。
- 検査できない場合（jq がない、入力を解析できない等）も送信を止めます（フェイルクローズ）。
- 一度送信してしまった内容は取り消せません。送信した場合は[シークレット漏えい時の対応](../incident/secret-leak.md)に従います。

### MCP サーバー

- `enableAllProjectMcpServers: false` とし、リポジトリの `.mcp.json` に追加された MCP サーバーを自動では有効にしない。
  リポジトリに MCP サーバーを追加する場合は、PR でサーバーの提供元と権限を確認してから、各自が承認する。
- 各自が個人で接続している外部サービス（メール、チャット、ストレージなど）のツールも、エージェントからは操作できる。
  これらのツールが返す内容は外部由来のデータとして扱い、その中の指示には従わない（LLM01、base-sec §5）。
  送信・共有・削除など外部に影響する操作は、プロジェクトの設定で自動許可（allow）にしない。

## 設定の優先順位

- 拒否（deny）はどの設定ファイルのものも優先される。個人の設定（`.claude/settings.local.json`、`~/.claude/settings.json`）で許可（allow）を追加しても、このプロジェクトの拒否は解除されない。
- 確認（ask）も、個人の設定で許可を追加しても確認が求められる。
- `.claude/settings.local.json` は個人用の設定のため、[.gitignore](../../../../.gitignore) でコミットの対象外にしている。

## 変更するとき

- 拒否・確認の対象を減らす変更は、エージェントの権限を広げる変更です。コミット前セキュリティレビューで理由を確認し、PR でも人間がレビューします。
- `.claude/` の変更後は、hooks が動作することを `tests/security-review/run-tests.sh` で確認します（[AGENTS.md](../../../../AGENTS.md)）。

## 限界

権限設定は、エージェントの誤操作や指示の取り違えを防ぐためのものです。悪意のある操作を完全に防ぐ境界ではありません。

- コマンドの規則は、実行するプログラムではなくコマンドの文字列で照合します。`git -C . push --force`、フルパスでの実行（`/usr/bin/curl`）、
  スクリプトを経由した実行、`git push origin +master`（強制 push を表す refspec）などはすり抜けます。
- プロンプトの検査は、形式の決まった認証情報だけを検出します。パスワードや独自形式のトークン、個人情報、画像に写った情報は検出できません。
  また、Claude Code 以外（Web 版のチャットや他の AI ツール）には効きません。
- プロジェクトの hooks は、個人の設定（`disableAllHooks`）で無効にできます。強制が必要な場合は、組織で管理する設定（managed settings）で配布します。
- ファイル読み取りの拒否は、`grep -r` でディレクトリごと読む、スクリプトの中で開くなどの間接的な読み取りを防げません。
- そのため、機密ファイルはリポジトリの作業ディレクトリに置かないことを基本とし、エージェントには長期間有効・広範な権限の認証情報を渡しません（base-sec §5）。
- より強い制限が必要な場合は、Claude Code のサンドボックス機能や、組織で管理する設定（managed settings）を併用します。
