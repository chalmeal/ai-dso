# 取り込み先のリポジトリが独自の git hooks を持てるようにする

| 項目 | 内容 |
| --- | --- |
| 状態 | 完了 |
| 作成日 | 2026-12-17 |
| 承認 | mizusawa |
| 完了日 | 2026-12-17 |
| 関連 | [#18](https://github.com/chalmeal/ai-dso/issues/18) |

## 背景・目的

ai-dso を導入すると `.githooks/` は `sync` のディレクトリになり、取り込み先は自分のフックを置けなくなる。

- ai-dso にないファイル（例: push 先のブランチを制限する `pre-push`）を `.githooks/` に置くと、`sync.sh init` が衝突で失敗し、導入後も ai-dso-sync-check が改変として検出する。
- git は `core.hooksPath`（`.githooks`）のフックしか実行しないため、取り込み先のフックを別の場所に移すだけでは動かない。

本計画では、ai-dso のフックから、manifest で管理しない決まった場所にある取り込み先のフックに処理を委ねる仕組みを作る。
ai-dso の検査（base-sec の承認の確認・シークレットの検出・レビュー済みの確認）とトレーラーの付与は、取り込み先のフックで回避・上書きできないようにする。
なお harness.md の範囲では `.githooks/`・`scripts/` の変更に計画は不要だが、依頼により計画を作る。

## 対応内容

| ファイル | 変更 |
| --- | --- |
| `.githooks/pre-push`（新規） | 取り込み先の `pre-push` に委ねる（ai-dso の検査はない） |
| `.githooks/pre-commit` | ai-dso の検査の後に取り込み先の `pre-commit` を実行し、ステージの内容が変わっていないことを確認する |
| `.githooks/commit-msg` | 取り込み先の `commit-msg` を先に実行し、成功したら ai-dso がトレーラーを付ける |
| `scripts/security-review/lib.sh` | 取り込み先のフックを検証して実行する共通関数を追加する |
| `scripts/setup.sh` | `.githooks.local/` があるときだけ、その中のファイルに実行権限を付ける |
| `tests/security-review/run-tests.sh` | 取り込み先のフックの節を追加する（下記「テスト」） |
| `tests/ai-dso-sync/run-tests.sh` | `.githooks.local/` があっても `sync.sh init` が衝突しないことのテストを1件追加する |
| `ai-dso/methods/develop/adoption.md` | 初回導入の「既存の git hooks」の行を更新し、取り込み先のフックの置き方の節を追加する |
| `ai-dso/methods/security/git/pre-commit-review.md` | git hooks の説明に、取り込み先のフックとの実行順を追記する |
| `CHANGELOG.md` | 「未リリース」に追加する（取り込み先の対応は不要。版は MINOR の v1.1.0 を想定。タグは管理者が付ける） |
| `docs/plan/` | 本計画と `README.md` の一覧 |

### テスト

`tests/security-review/run-tests.sh` に次を加え、既存のテスト・`tests/ai-dso-sync/run-tests.sh`・shellcheck がすべて成功することを確認する。

- 委ねる: 取り込み先のフックが実行され、git からの引数が渡る（pre-push・pre-commit・commit-msg）
- 委ねる先がない: `.githooks.local/` やフックがなければ、これまでどおりの動作で成功する
- 終了コード: 取り込み先のフックの終了コードがそのまま返る（pre-push で 0 以外 → push が止まる）
- 標準入力: pre-push の標準入力（ref の行）がそのまま渡る
- 失敗にする場合: シンボリックリンクのフック、シンボリックリンクの `.githooks.local/`、実行権限のないフック、通常のファイルでないもの
- 回避できない:
  - 成功するだけの取り込み先の `pre-commit` があっても、未レビュー・シークレットを含む・base-sec の未承認の変更はコミットできない（取り込み先のフックは実行されない）
  - 取り込み先の `pre-commit` がステージの内容を変えたら失敗する
  - トレーラーを消す取り込み先の `commit-msg` があっても、`Security-Review` トレーラーが付く
  - 委ねる先を指すような環境変数（例: `AIDSO_LOCAL_HOOKS_DIR`）を設定しても、委ねる先は `.githooks.local/` のまま変わらない
- `AIDSO_SKIP_SECURITY_REVIEW` のときも取り込み先の `pre-commit` が実行される

### 対象外

- `.githooks.local/` を base-sec の BS-PROC-05（PR で人間が確認する対象）に加えること。base-sec の変更で責任者の承認が必要なため、別の Issue で扱う。本計画では、adoption.md で取り込み先に pj-sec・CODEOWNERS での扱いを検討するよう案内するにとどめる。
- 取り込み先のフックを shellcheck の CI（`security.yml`、`adapt`）の対象に加えること。取り込み先が `adapt` で調整する。
- `pre-commit`・`commit-msg`・`pre-push` 以外のフック（`post-checkout` など）への委譲。必要になったら同じ仕組みで追加する。
- ai-dso 自身に `.githooks.local/` を置くこと。

## 設計方針

### 置き場所と呼び出し方

- 取り込み先のフックは `<ワークツリーのルート>/.githooks.local/<フック名>` に置く。manifest にないため、sync の衝突・改変の検出の対象にならない。
- パスは `git rev-parse --show-toplevel` と固定の文字列だけから作る。フック名は各フックに直書きし、`$0`・引数・環境変数から作らない。共通関数はフック名を `pre-commit`・`commit-msg`・`pre-push` のいずれかに限る。
- 共通関数は `scripts/security-review/lib.sh` に置く。`.githooks/` の下に補助ファイルを置くと、git がフックとして扱い、shellcheck の CI（`.githooks/*`）の対象にも入るため置かない。
- 関数の案（名前は実装時に調整する）:
  - `aidso_local_hook <フック名>`: 取り込み先のフックのパスを検証する。ない場合は何も出力せず 0、実行してよい場合はパスを出力して 0、実行できない場合はエラーを表示して 1 を返す。
  - 各フックは、パスが返ったときだけ、引数（`"$@"`）と標準入力をそのまま渡して実行する。

### 検証（安全側に倒す）

| 状態 | 扱い | 理由 |
| --- | --- | --- |
| `.githooks.local/` もフックもない | 何もせず成功 | 取り込み先が使わない場合は、これまでの動作と変えない |
| `.githooks.local/` またはフックがシンボリックリンク（リンク先がなくても） | 失敗（理由を表示） | リポジトリの外の任意のファイルを実行させない。リンク先がリポジトリ内かどうかの判定は複雑になるため、一律に拒否する |
| フックが通常のファイルでない（ディレクトリなど） | 失敗 | 意図しない状態のため |
| フックに実行権限がない | 失敗（`chmod +x` か `scripts/setup.sh` を案内） | git 本体は警告して無視するが、push の保護のようなフックが黙って無効になるのを防ぐ |

### フックごとの実行順

| フック | 実行順 | 回避・上書きを防ぐ仕組み |
| --- | --- | --- |
| `pre-push` | 取り込み先のフックに委ねるだけ（`exec`） | ai-dso の検査はない。引数・標準入力・終了コードはそのまま |
| `pre-commit` | ① base-sec の承認の確認 → ② シークレットの検出 → ③ レビュー済みの確認 → ④ 取り込み先のフック → ⑤ ステージのツリーが ④ の前と同じかを確認 | ①〜③ で失敗したら ④ を実行しない。④ がステージを変えると、レビュー済みと違う内容がコミットされるため、⑤ で失敗にする（フォーマッタの自動修正などは、取り込み先のフックでは失敗させ、開発者が修正して再レビューする） |
| `commit-msg` | ① 取り込み先のフック → ② ai-dso のトレーラーの付与 | ai-dso は最後にトレーラーを付けるため、取り込み先のフックで消せない。検査は `pre-commit` で終わっているため、「ai-dso の検査が先」は守られる |

- `AIDSO_SKIP_SECURITY_REVIEW`（人間による緊急時のスキップ）のとき: `pre-commit` は ①（スキップできない）→ スキップの記録 → ④ を実行して ④ の終了コードを返す。スキップの対象は ai-dso のレビューだけで、取り込み先のフックは実行する。ステージの内容はレビューしていないため ⑤ は行わない。
- `pre-commit` の ④ が失敗したら、その終了コードを返す。

### scripts/setup.sh

- `.githooks.local/` が通常のディレクトリ（シンボリックリンクでない）のときだけ、その直下の通常のファイルに `chmod +x` を付ける。ないときにグロブが展開されずに失敗しないようにする。

### ドキュメント

- adoption.md:
  - 初回導入の手順 2 の表の「既存の git hooks」の行: `core.hooksPath=.githooks`。既存の `.githooks/` のフックは `.githooks.local/` に移す。husky・lefthook などがあれば、どちらかにまとめる。
  - 衝突の行: `.githooks/` にある ai-dso にないフックは `.githooks.local/` に移して解消する、と追記する。
  - 新しい節「取り込み先の git hooks」: 置き場所、各フックの実行順、失敗になる条件（シンボリックリンク・実行権限なし・ステージの変更）、`.githooks.local/` は sync の対象外で取り込み先がレビューすること（pj-sec・CODEOWNERS で扱いを決める）。
- pre-commit-review.md: git hooks の行・説明に、取り込み先のフックが ai-dso の検査の後（`commit-msg` は前）に実行されることを追記する。

## セキュリティ上の考慮

- base-sec:
  - BS-PROC-03: hooks の回避は人間だけが行う。取り込み先のフックは ai-dso の検査の後にだけ実行し、検査を飛ばす経路を作らない。base-sec の承認の確認はスキップ時も従来どおり行う。
  - BS-PROC-05: `.githooks/` の変更は PR で人間が確認する（本変更も対象）。`.githooks.local/` は現在の基準の対象外のため、取り込み先での扱いを adoption.md で案内する（基準の変更は対象外）。
  - BS-SECRET-06: コミット前のシークレット検出は、取り込み先のフックの有無にかかわらず必ず実行する。
  - BS-AI-01・03: AI が `.githooks.local/` にフックを書くと、開発者の手元で実行されるコードになる。ai-dso の検査は先に必ず実行されるため回避にはならないが、レビューの対象であることを adoption.md に書く。
- 実装（OWASP Top10 A03 インジェクション・A08 ソフトウェアとデータの整合性、IPA「OS コマンド・インジェクション」）:
  - 実行するパスを外部の値（環境変数・`$0`・引数）から組み立てない。引数は配列（`"$@"`）のまま渡し、`eval` やシェルへの文字列の展開をしない。
  - シンボリックリンクによる参照先の差し替えを拒否する。
- CI/CD（CI/CD Top10 CICD-SEC-1 フロー制御の不備）: 開発者の手元のフックは補助であり、最終的な確認はセキュリティ CI（#2 のトレーラーの確認など）で行う。本変更は CI の確認を変えない。
- LLM Top10 LLM06（過剰な自律性）: 本変更は AI の権限を広げない。Claude Code の hook（`require-security-review.sh`）の `--no-verify` などの拒否は変えない。

## 運用への影響

- 取り込み先: `.githooks.local/` がなければ動作は変わらない（`pre-push` は何もせずに成功する）。対応は不要。
- 既存の `.githooks/` に独自のフックを持つ取り込み先は、導入・取り込み時に `.githooks.local/` に移す。
- 取り込み後、各開発者は `scripts/setup.sh` を実行し直すと、`.githooks.local/` のフックに実行権限が付く（git が実行権限を記録していれば不要）。

## 未決事項

なし（Issue #18 の未確定事項 1〜7 は推奨案で決定済み）

## 決定事項（ADR）

### ADR-034: 取り込み先の git hooks は .githooks.local/ に置き、ai-dso のフックから委ねる

- 状態: 採用
- 背景: `.githooks/` は `sync` のため取り込み先がフックを置けない。git は `core.hooksPath` のフックしか実行しない。
- 選択肢: (A) `.githooks.local/` に置き ai-dso のフックから委ねる (B) `.githooks-local/` (C) `.ai-dso/hooks/` (D) `.githooks/` の一部を `adapt` にする
- 決定: (A)。パスは固定とし、`pre-commit`・`commit-msg`・`pre-push` で委ねる。シンボリックリンク・通常のファイルでないもの・実行権限のないものは失敗にする。
- 影響: 取り込み先は `.githooks/` を変えずに独自のフックを持てる。`.githooks.local/` は sync の改変検出の対象外となり、取り込み先がレビューする。(D) は hooks 全体の改変検出が効かなくなるため採らない。(C) は ai-dso の管理情報と意味が混ざるため採らない。

### ADR-035: ai-dso の検査とトレーラーを、取り込み先のフックで回避・上書きできない順序にする

- 状態: 採用
- 背景: 取り込み先のフックは、ステージの変更やコミットメッセージの書き換えで、ai-dso の検査・トレーラーを無効にできる。
- 選択肢: `pre-commit` は (a) ai-dso の検査 → 取り込み先 → ステージの再確認 (b) 取り込み先 → ai-dso の検査。`commit-msg` は (a) 取り込み先 → ai-dso のトレーラー (b) ai-dso → 取り込み先 → トレーラーの確認
- 決定: `pre-commit` は (a)、`commit-msg` は (a)。`AIDSO_SKIP_SECURITY_REVIEW` のときも取り込み先の `pre-commit` は実行する。
- 影響: 取り込み先の `pre-commit` でステージを自動修正するフック（フォーマッタなど）は失敗になり、開発者が修正・再レビューする。`commit-msg` のトレーラーは取り込み先のメッセージの検査の後に付くため、取り込み先のフックはトレーラーを含まないメッセージを検査する。

## 実施記録

### 実施した内容

- `scripts/security-review/lib.sh` に `aidso_local_hook <フック名>` を追加した。フック名を3つに限り、パスを `<ルート>/.githooks.local/<フック名>` に固定し、シンボリックリンク（`.githooks.local/` 自体を含む、リンク先がない場合も）・通常のファイルでないもの・実行権限のないものを失敗にする。
- `.githooks/pre-push` を追加し、`.githooks/pre-commit`・`.githooks/commit-msg` を設計方針の実行順で変更した。
- `scripts/setup.sh` に、`.githooks.local/` が通常のディレクトリのときだけ直下のファイルに実行権限を付ける処理を追加した。
- テスト: `tests/security-review/run-tests.sh` に「M. 取り込み先の git hooks」（28件）、`tests/ai-dso-sync/run-tests.sh` に2件を追加した。`tests/security-review/run-tests.sh`（OK=109 NG=0）、`tests/ai-dso-sync/run-tests.sh`（OK=74 NG=0）、shellcheck がすべて成功した。
  - テストが回避を検出できることを、リポジトリの外のコピーで確認した（`pre-commit` のステージの比較を外す、`commit-msg` の順序を逆にすると、該当の3件が NG になる）。
- ドキュメント: `adoption.md`（衝突するファイル・既存の git hooks の行、「取り込み先の git hooks」の節）、`pre-commit-review.md`（git hooks の行）、`CHANGELOG.md`（未リリースの「追加」）を更新した。

### 計画との差分

- `pre-commit` での取り込み先のフックの検証（シンボリックリンク・実行権限など）は、base-sec の承認の確認の後、緊急時のスキップの判定の前に行うことにした。スキップの有無にかかわらず、不正な状態のフックを早く検出するため。実行は計画どおり、ai-dso の検査の合格後（スキップ時はスキップの記録の後）。
- `tests/ai-dso-sync/run-tests.sh` では、テスト用の ai-dso 役の manifest に `.githooks/` を `sync` として加え、「`.githooks/` の独自のフックは衝突し、`.githooks.local/` に移せば導入できる」ことを確認するテストにした（計画では「衝突しないこと」の1件）。
- `pre-commit-review.md` は表の git hooks の行だけを更新し、図は変えていない（ai-dso の検査の流れは変わらないため）。
- テストファイルへの追記を Bash（ヒアドキュメント）で行おうとしたところ、Claude Code の hook（`require-security-review.sh`）が、コマンドの文字列に `AIDSO_SKIP_SECURITY_REVIEW` と `git commit` を含むことを理由に拒否した。コミットではなくファイルの編集のため、Edit ツールで編集した。テストの実行（一時ディレクトリの使い捨てのリポジトリでのコミット）は hook の対象にならない。

### 残った課題

- `.githooks.local/` を base-sec の BS-PROC-05 の対象に加えるかは、別の Issue で扱う（本計画の対象外）。
- 版 v1.1.0 のタグは、ai-dso の管理者が付ける。

## 計画の変更履歴

| 日付 | 変更内容 | 承認 |
| --- | --- | --- |
