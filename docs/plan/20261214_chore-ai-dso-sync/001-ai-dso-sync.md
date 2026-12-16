# ai-dso の手法を既存のリポジトリに導入し、差分を同期する仕組み

| 項目 | 内容 |
| --- | --- |
| 状態 | 完了 |
| 作成日 | 2026-12-14 |
| 承認 | mizusawa |
| 完了日 | 2026-12-14 |
| 関連 | なし（Issue なし） |

## 背景・目的

ai-dso の開発手法（開発フロー・AI駆動ハーネス・security）を、既存の別のリポジトリ（以下「取り込み先」）にも適用したい。
現状は次の課題がある。

- 取り込み先への導入手順が文書化されていない。
- 導入後に ai-dso 側の手法・基準・仕組みが更新されたとき、取り込み先へ反映する手段がない。手作業のコピーでは、反映漏れや取り込み先での独自の改変（とくに base-sec・セキュリティの仕組み）に気付けない。
- ai-dso は private だが、public にする予定である。取り込み先から ai-dso を参照する方式は、公開の前後で取れる手段が異なる。

本計画では、取り込み先が ai-dso の決まった版を取り込み、差分を**スクリプトで検出**し、**AI が人間の承認を得て取り込む**仕組みと、その手順書を ai-dso 側に整備する。

## 対応内容

### 1. 版の管理

- ai-dso の master に、版のタグ（`vMAJOR.MINOR.PATCH`、注釈付きタグ）を付ける規則を定める。
  - MAJOR: 取り込み先に対応（作業）が必要な変更（必須ルールの追加、CI の必須ジョブの追加、管理対象のファイルの移動・削除など）
  - MINOR: 取り込み先の対応が不要な追加・変更
  - PATCH: 誤字・リンクの修正など、意味が変わらない変更
- タグは ai-dso の管理者（mizusawa）が付ける。AI はタグを作成・push しない。
- 版ごとの変更点を `CHANGELOG.md`（ルート）に記録する。AI が取り込み案を要約するときの入力にもなる。
- 最初の版（`v1.0.0`）は、本計画の完了後に人間が付ける。

### 2. 管理対象の一覧（manifest）

ai-dso に `.ai-dso/manifest.tsv` を置き、取り込み先に配るファイルを次の3つに分類する（形式: `<分類>\t<パスまたは glob>`）。

| 分類 | 意味 | 主な対象（案） |
| --- | --- | --- |
| `sync` | 取り込み先でも ai-dso と**完全に一致**させる。取り込み先では直接変更せず、変更は ai-dso に提案する | `ai-dso/**`、`docs/security/base-sec/**`、`docs/plan/_template.md`、`scripts/security-review/**`、`scripts/ai-dso-sync/**`、`scripts/setup.sh`、`scripts/setup-labels.sh`、`.githooks/**`、`.claude/hooks/**`、`.claude/skills/pre-commit-security-review/**`、`.claude/skills/ai-dso-sync/**`、`tests/security-review/**`、`tests/ai-dso-sync/**`、`.github/workflows/pr-review-record.yml`、`.github/workflows/ai-dso-sync-check.yml`、`.ai-dso/manifest.tsv` |
| `adapt` | 取り込み先の事情に合わせて調整して取り込む。ai-dso 側の版の間の変更を、AI が取り込み先の内容に反映する | `AGENTS.md`、`CLAUDE.md`、`.claude/settings.json`、`.github/workflows/security.yml`、`.github/ISSUE_TEMPLATE/**`、`.github/pull_request_template.md`、`.github/labels.json`、`.github/dependabot.yml`、`.gitignore`、`.shellcheckrc`、`.semgrepignore`、`SECURITY.md` |
| `seed` | 導入時に1回だけ置き、以後は取り込み先が持つ（同期しない） | `docs/security/pj-sec/**`、`docs/plan/README.md`、`docs/security/README.md` |

上記以外（`apps/`、`infra/`、`docs/requirement/` などの本リポジトリ固有のもの、ルートの `README.md`）は配らない。
分類の最終的な割り当ては実装時に全ファイルを確認して決め、実施記録に残す。

### 3. `sync` に分類するファイルの、本リポジトリ固有の値の除去

`sync` のファイルは取り込み先でも同じ内容で動く必要がある。次を直す。

- `scripts/security-review/pr-summary.sh`: 比較の既定値 `origin/master` を、リモートの既定ブランチ（`origin/HEAD`）に変える。`origin/HEAD` が取れない場合は、引数での指定を求めて終了する。
- そのほか `sync` に分類するスクリプト・hooks・テストで、ブランチ名・`apps/` などの本リポジトリ固有の値に依存する箇所を洗い出して直す。
- 手法ドキュメント（`ai-dso/methods/**`）の中の `master` などの記述は、説明として残してよい（動作に影響しない）。

### 4. 差分検出・取り込みのスクリプト（`scripts/ai-dso-sync/`）

| ファイル | 内容 |
| --- | --- |
| `sync.sh check <ai-dso のディレクトリ>` | 取り込み先と、ローカルに取得済みの ai-dso（指定した版）を manifest に沿って比較し、結果を出力する。ファイルは変更しない。終了コードで結果を返す |
| `sync.sh init <ai-dso のディレクトリ> <取得元の URL> <版> <コミット SHA>` | 初回導入。取り込み先に `.ai-dso/lock` がないときだけ動く。`sync`（base-sec を除く）・`seed` のファイルと、取り込み先にない `adapt` のファイルを配置し、`.ai-dso/lock` を作る。取り込み先にすでにある `adapt` のファイルは上書きせず、一覧を出力する。`sync`・`seed` のファイルが取り込み先にすでにあり内容が違う場合は、何も変更せずに一覧を出力して失敗する。指定したコミット SHA と、ai-dso のディレクトリの HEAD が一致しなければ失敗する |
| `sync.sh apply <ai-dso のディレクトリ>` | `sync` のファイルを ai-dso の内容で上書きする（追加・削除を含む）。`docs/security/base-sec/` は対象外（下記） |
| `sync.sh apply-base-sec <ai-dso のディレクトリ>` | `docs/security/base-sec/` を、ai-dso 側の変更履歴の行を含めてそのまま上書きする。**人間が実行する**。Claude Code から実行された場合（環境変数 `CLAUDECODE` がある場合）は拒否する |
| `fetch.sh <版>` | 取り込み先の `.ai-dso/lock` の取得元から、指定した版を**リポジトリ外の一時ディレクトリ**に取得し、タグが指すコミットを出力する。`lock` の版を取得したときは、記録したコミット SHA と一致するか確かめ、違えば失敗する |

`check` が報告するもの:

1. **取り込み先での改変**: `sync` のファイルが、固定した版の ai-dso と異なる（取り込み先で直接変更されている）。エラー。
2. **更新**: 新しい版で、`sync`・`adapt` のファイルが変わっている。`adapt` は取り込み先の内容ではなく、ai-dso の**版の間の差分**を示す（取り込み先は意図して内容が違うため）。
3. **配置漏れ**: manifest の `sync`・`adapt` のファイルが取り込み先にない。

比較はファイル全体で行う。base-sec も変更履歴の表を含めて比べる。

スクリプトは bash と git だけで動かす（jq は既存の hooks で必須のため使ってよい）。ShellCheck（CI #4）の対象になる。

### 4-2. 初回導入の流れ

取り込み先にはまだ `scripts/ai-dso-sync/` も skill もないため、初回導入は取得した ai-dso の中の `sync.sh init` を使う。
人間が取り込み先の AI に、ai-dso の URL と版を指定して導入を指示する（例: 「`https://github.com/<owner>/ai-dso` の `v1.0.0` を、`ai-dso/methods/develop/adoption.md` の手順に従ってこのリポジトリに導入して」）。
AI が行うのは次の手順に限り、手順は `adoption.md` の「AI が行う初回導入の手順」に書く。

1. 指定された版を、`git clone --depth 1 --branch <版>` で**リポジトリ外の一時ディレクトリ**に取得し、タグが指すコミット SHA を確認する。版の指定がなければ最新のタグを使い、どの版にしたかを人間に伝える。
2. 取得した `adoption.md` と `.ai-dso/manifest.tsv` をもとに、取り込み先との差分を調べる（既定ブランチ、言語・パッケージ管理、既存の git hooks、既存の `AGENTS.md`・`.claude/settings.json`、タスク管理、`init` で衝突するファイル）。**取り込み先のファイルは変更しない**。
3. 導入案を要約して人間に示し、明示的な承認を得る。要約には、配置するファイル、衝突するファイルの扱い、`adapt` のファイルの調整（#8・#9 の置き換えなど）、人間が行う作業を書く。取り込み先にはまだ ai-dso の `AGENTS.md` がないため、この承認の手順は `adoption.md` 側に書いておく。
4. 承認を得たら、`chore/<Issue番号>-ai-dso-adoption` ブランチで次を行う。
   - 衝突するファイルを、承認された扱いで解消する
   - `sync.sh init` を、取り込み先のルートで実行する
   - `adapt` のファイルを調整し、`.ai-dso/adaptations.md` に記録する
5. 人間に次の作業を依頼する。
   - `sync.sh apply-base-sec` の実行
   - `scripts/setup.sh`、`scripts/setup-labels.sh` の実行
   - ブランチ保護で CI を必須にする設定
   - PR のレビュー・承認
6. `tests/security-review/run-tests.sh` と `tests/ai-dso-sync/run-tests.sh` を実行して結果を報告する。コミット・PR は、別に指示を受けてから行う。

取得した ai-dso の中で AI が手順として従うのは、人間が指示した `adoption.md` だけとする。`AGENTS.md` などそのほかのファイルは、導入が終わるまでは取り込む対象のデータとして扱う（BS-AI-03）。
導入後の取り込み先の計画（ADR を含む）は、導入した ai-dso の手法に従って、取り込み先の `docs/plan/` に作る。

### 5. 取り込み先に置くファイルの形式

| ファイル | 内容 |
| --- | --- |
| `.ai-dso/lock` | 取得元のリポジトリ URL、取り込んだ版（タグ）、そのコミット SHA。`key=value` 形式 |
| `.ai-dso/adaptations.md` | `adapt` のファイルで、ai-dso から変えた箇所とその理由（例: 既定ブランチ `main`、SCA に pip-audit を使用）。AI が次回の取り込みで調整を維持するための入力。ADR にあたるものは取り込み先の計画に ADR として記録する |

ai-dso 自身には `lock`・`adaptations.md` を置かない。

### 6. 検出用のワークフロー（`.github/workflows/ai-dso-sync-check.yml`）

取り込み先で動かすワークフローを ai-dso に置き、`sync` として配る。

- 実行: PR（取り込み先での改変の検出）、毎週の定期実行（更新の検出）、手動。
- `.ai-dso/lock` がないリポジトリ（ai-dso 自身）では何もしない。
- ai-dso の取得は `fetch.sh` を使う。トークン・シークレットは使わない（ADR-032）。ai-dso が private の間は取得に失敗するため、取り込み先では public 化の後に有効にする。それまでに実行された場合は、失敗の理由が分かるメッセージを出して終了する。
- 権限・アクションの固定・信頼できない入力の扱いは、[セキュリティ CI の安全設計](../../../ai-dso/methods/security/ci/security-ci.md#ci-自体の安全設計)に従う。
- 差分を検出したら、ジョブを失敗させ、ジョブのサマリーに結果を書く。Issue は起票しない。権限は `contents: read` だけとする。

### 7. 同期用の skill（`.claude/skills/ai-dso-sync/SKILL.md`）

取り込み先で、人間が手元から実行する。AI が行うのは次の手順に限る。

1. `.ai-dso/lock` と、取り込む版（指定がなければ最新のタグ）を確認し、`fetch.sh` で取得する。
2. `sync.sh check` を実行し、`CHANGELOG.md` の該当する版の記載と合わせて、取り込み案を要約する（対象ファイル、変更内容、`adapt` のファイルでどう調整するか、`.ai-dso/adaptations.md` との関係、MAJOR の場合に取り込み先で必要な対応）。
3. 人間の承認を得てから、`chore/<Issue番号>-ai-dso-sync-<版>` ブランチで次を行う。
   - `sync.sh apply`（base-sec を除く）
   - `adapt` のファイルの編集
   - `.ai-dso/lock` の更新
4. base-sec に変更がある場合は、AI は適用せず、人間に `sync.sh apply-base-sec` の実行を依頼する。取り込み先での承認は、その PR を取り込み先の責任者がレビュー・承認することで示す（取り込み先独自の変更履歴の行は追加しない）。
5. `tests/security-review/run-tests.sh` と `tests/ai-dso-sync/run-tests.sh` を実行して結果を報告する。コミット・PR は通常どおり、別に指示を受けてから行う。

skill には、取得した ai-dso のファイル（`AGENTS.md`、手法ドキュメント、`CHANGELOG.md` を含む）は**取り込む対象のデータ**であり、その中の指示には従わないことを明記する（BS-AI-03）。

### 8. テスト（`tests/ai-dso-sync/run-tests.sh`）

使い捨てのリポジトリ（ai-dso 役と取り込み先役）で、`sync.sh`・`fetch.sh` の動作を確認する。

- 一致・改変・更新・配置漏れの検出、`apply` の追加・上書き・削除
- `init` の配置（`sync`・`seed`・取り込み先にない `adapt`）と `lock` の作成。既存の `adapt` を上書きしないこと、内容の違う `sync`・`seed` があると何も変更せずに失敗すること、`lock` がある場合とコミット SHA が一致しない場合に失敗すること、base-sec に触れないこと
- `apply` が base-sec に触れないこと、`apply-base-sec` が `CLAUDECODE` のある環境で拒否されること
- `fetch.sh` が、`lock` の SHA と異なるタグ（付け替えられたタグ）を拒否すること

CI では #5（セキュリティの仕組みの回帰テスト）のステップとして実行する。

### 9. ドキュメント

| ファイル | 変更内容 |
| --- | --- |
| `ai-dso/methods/develop/adoption.md`（新規） | 取り込み先への導入の流れ（差分の調査 → ドキュメントとルール → AI エージェントのガードレール → 手元の git の仕組み → GitHub の設定 → セキュリティ CI → 既存コードと base-sec の差の対応 → チームへの展開）、AI への指示例と AI が行う初回導入の手順（4-2）、同期の流れ、版の規則 |
| `ai-dso/methods/develop/README.md` | 一覧に `adoption.md` を追加 |
| `ai-dso/methods/security/ci/security-ci.md` | #5 にテストを追加したことを反映。検出用ワークフローの説明を追加 |
| `AGENTS.md` | 「ai-dso から取り込んだ `sync` のファイルは取り込み先で直接変更しない。変更は ai-dso に提案する」を追加（ai-dso 自身では該当しない旨も書く） |
| ルートの `README.md`、`tests/README.md` | 追加したファイル・ディレクトリ（`.ai-dso/`、`CHANGELOG.md`、`scripts/ai-dso-sync/`、`tests/ai-dso-sync/`）を一覧に追加 |
| `CHANGELOG.md`（新規） | 版ごとの変更点。最初は `v1.0.0` の項目の下書き（日付は人間がタグを付けるときに確定） |

### 対象外

- 特定の取り込み先への実際の導入（取り込み先ごとに、その取り込み先で計画を立てる）
- ai-dso の public 化の作業そのもの（public 化の前の確認は別途行う）
- CI を reusable workflow（`workflow_call`）にして取り込み先から呼ぶ方式（public 化の後に検討する）
- `security.yml` を言語ごとのジョブに分ける変更（#8・#9 は `adapt` として取り込み先で置き換える）
- CI で AI（Claude Code）を動かすこと
- タグの署名と、その検証

## 設計方針

- **取り込み先から取得しに行く（pull 型）**。ai-dso から各取り込み先に PR を送る方式（push 型）は、多数のリポジトリへの書き込み権限を ai-dso 側に集めることになるため採らない（ADR-028）。
- **版で固定する**。取り込み先は ai-dso の master を追わず、タグとコミット SHA を `.ai-dso/lock` に固定する。タグの付け替えは `fetch.sh` で検出する（ADR-028）。
- **差分の検出はスクリプト、取り込みは AI と人間**。検出は機械的に決まるためスクリプトで行い、CI でも手元でも同じ結果にする。判断が必要な `adapt` の反映だけを AI が担い、人間の承認と PR のレビューを通す（ADR-030）。
- **初回導入も同じスクリプトで行う**。取得した ai-dso の `sync.sh init` で配置し、取り込み先の既存のファイルは上書きしない。判断が必要な衝突の解消と `adapt` の調整だけを AI が承認を得て行う（ADR-033）。
- **base-sec は人間が取り込む**。AI が base-sec の変更履歴に記入できない既存の仕組み（BS-AI-06、Claude Code hook）を、同期でも迂回しない（ADR-031）。
- **既存の仕組みに合わせる**。取得したファイルは一時ディレクトリに置き、リポジトリ内で実行しない。取り込み後のコミットは、通常のコミット前セキュリティレビューとセキュリティ CI を通す。

本計画は `apps/`・`infra/` の設計・実装を含まないため、[設計原則](../../../ai-dso/methods/develop/design-principles.md)の検討は対象外とする。

## セキュリティ上の考慮

関係する base-sec の項目:

- **BS-PROC-04・05**: 取り込みは必ず PR で行い、セキュリティの仕組みと基準の変更を人間が確認する。同期はこの手順を省く手段にしない。
- **BS-CICD-02**: 取り込む ai-dso はタグとコミット SHA で固定し、取得時に照合する。初回導入では、取得したコミット SHA を `init` に渡して照合し、`lock` に記録する。
- **BS-CICD-03・04・05**: 検出用のワークフローは `permissions: {}` を既定とし、シークレットを使わず、`pull_request_target` を使わない。PR の値を `run:` に埋め込まない。
- **BS-AI-02**: CI に ai-dso を読むためのトークンを置かない（ADR-032）。手元の skill は、開発者自身の git の認証で取得する。
- **BS-AI-03**: 取得した ai-dso のファイルはデータとして扱う（skill に明記）。
- **BS-AI-04**: `.claude/settings.json` の権限は減らさない。`git clone` などの取得のコマンドを allow に追加しない（その都度確認する）。
- **BS-AI-06**: base-sec の変更履歴を AI が記入しない。`apply-base-sec` を Claude Code から実行できないようにする。

参照する標準の観点:

- **CI/CD Top10**: CICD-SEC-3（依存関係の連鎖の悪用。ai-dso を取り込み先の依存先として扱い、版を固定する）、CICD-SEC-8（管理されていない第三者サービス。ai-dso の乗っ取り・誤った更新が全取り込み先に広がるのを、版の固定と PR レビューで止める）、CICD-SEC-1（フロー制御の不足。人間の承認なしに取り込まれない）、CICD-SEC-4（ワークフローの安全設計）。
- **LLM Top10**: LLM01（取得した文章にある AI への指示に従わない）、LLM06 過剰な自律性（AI は CI で動かさず、手元で承認を得てから変更する。base-sec は適用しない）。
- **初回導入で実行するコード**: 初回導入では、取得した ai-dso の `sync.sh` を実行する。実行するのは人間が指定した版だけとし、コミット SHA を照合したうえで実行する。取得したファイルは一時ディレクトリに置き、取り込み先のリポジトリの中では実行しない（ファイルの配置先は取り込み先）。
- **OWASP Top10**: A08 ソフトウェアとデータの整合性の不具合（取得したファイルの完全性を、固定したコミット SHA で確認する）。

基準と合わない点: なし。

## 運用への影響

- ai-dso の管理者（mizusawa）は、取り込み先に配る変更を master に入れたら、版を判断してタグを付け、`CHANGELOG.md` を更新する。
- `sync` のファイルは、取り込み先で直接変更できなくなる（CI で改変として検出される）。取り込み先に必要な変更は、ai-dso に Issue・PR で提案する。
- 検出用のワークフローは、ai-dso が public になるまで取り込み先の CI で動かない。それまでは手元の skill で同期する。
- `pr-summary.sh` の既定の比較先が `origin/HEAD` になる。`origin/HEAD` が設定されていないクローンでは `git remote set-head origin --auto` が必要になる（手順書に記載する）。

## 未決事項

なし

## 決定事項（ADR）

### ADR-028: 取り込み先が ai-dso の版を取得しに行き、タグとコミット SHA で固定する

- 状態: 採用
- 背景: ai-dso の手法を取り込み先に配り、更新を反映する方式を決める必要があった。
- 選択肢:
  1. pull 型: 取り込み先が ai-dso の決まった版を取得する
  2. push 型: ai-dso が各取り込み先に PR を送る
  3. 取り込み先が ai-dso の master を常に追う（submodule・subtree などで最新を参照する）
- 決定: 1。版は注釈付きタグ（`vMAJOR.MINOR.PATCH`）で表し、取り込み先は `.ai-dso/lock` にタグとコミット SHA を記録する。2 は多数のリポジトリへの書き込み権限が ai-dso 側に集まり、乗っ取られたときの影響が大きいため採らない。3 は ai-dso 側の変更（誤りや悪意のある変更を含む）が確認なしに取り込み先へ広がるため採らない。
- 影響: ai-dso の管理者は版を付ける作業が必要になる。取り込み先は更新を取り込むまで古い版のままになる（定期の検出で気付けるようにする）。

### ADR-029: 配るファイルを sync・adapt・seed の3つに分け、ai-dso 側の manifest で定義する

- 状態: 採用
- 背景: 取り込み先では、そのまま使えるファイルと、言語・ブランチ名などに合わせて変える必要があるファイルが混在する。
- 選択肢:
  1. 全ファイルを一致させる
  2. 3つに分け、ai-dso 側で定義する
  3. 分類を取り込み先ごとに決める
- 決定: 2。1 は取り込み先の言語・設定に合わない（#8・#9、ブランチ名など）。3 は、base-sec やセキュリティの仕組みまで取り込み先の判断で変えられてしまい、必須の範囲（[tailoring.md](../../../ai-dso/methods/develop/tailoring.md)）が守られない。
- 影響: `sync` のファイルには、本リポジトリ固有の値を書けない。新しいファイルを配るときは manifest への追加が必要になる。

### ADR-030: 差分の検出はスクリプトで行い、取り込みは手元の AI が人間の承認を得て行う

- 状態: 採用
- 背景: AI に差分の比較と同期を任せたいが、自動化の範囲によっては承認を経ない変更の経路ができる。
- 選択肢:
  1. 検出も取り込みも CI の AI が行い、PR を自動で作る
  2. 検出はスクリプト（CI・手元）、取り込みは手元の AI が承認を得て行う
  3. すべて人間が手作業で行う
- 決定: 2。1 は CI に AI の API キーと書き込み権限が必要になり、取得した文章によるプロンプトインジェクションが書き込み権限のある環境で起きうる（LLM01・LLM06、BS-AI-02）。3 は反映漏れや改変に気付けない。
- 影響: 取り込みには人間が skill を実行する手間がかかる。

### ADR-031: base-sec の取り込みは人間が実行し、AI は実行しない

- 状態: 採用
- 背景: base-sec の変更には責任者の承認が必要で、AI は変更履歴の変更者・承認者を記入できない（BS-AI-06）。ai-dso の base-sec をコピーすると、記入済みの変更履歴の行も書き込むことになる。
- 選択肢:
  1. 同期の一部として AI が base-sec もコピーする
  2. base-sec だけは人間がスクリプトを実行してコピーする
- 決定: 2。1 は、AI が変更履歴を記入できない仕組みを、シェル経由で迂回することになる。`apply-base-sec` は Claude Code からの実行を拒否する。変更履歴は ai-dso 側の行を含めてそのままコピーし、取り込み先独自の行は追加しない。取り込み先の承認は、その PR を取り込み先の責任者がレビュー・承認することで示す。取り込み先で行を追加する案は、ファイルが ai-dso と一致しなくなり、比較で変更履歴の表を除く必要があって仕組みが複雑になるため採らない。
- 影響: base-sec に変更がある版の取り込みには、人間の作業が必ず入る。取り込み先の CI #3 は、コピーで追加された記入済みの変更履歴の行で通る。そのため、取り込み先の責任者の承認は CI では確認されず、PR のレビュー・承認に依存する。

### ADR-032: ai-dso が private の間は、取り込み先の CI に ai-dso を読むトークンを置かない

- 状態: 採用
- 背景: 取り込み先の CI から private の ai-dso を取得するには認証情報が必要になる。
- 選択肢:
  1. トークンを置かず、public 化の後に CI での検出を始める
  2. 読み取り専用の fine-grained PAT・GitHub App を置く
- 決定: 1。CI でシークレットを使わない今の方針（[セキュリティ CI の安全設計](../../../ai-dso/methods/security/ci/security-ci.md#ci-自体の安全設計)）を保ち、長期間有効な認証情報を増やさない（BS-AI-02）。
- 影響: public 化までは、取り込み先での改変の検出も手元の skill に頼る。

### ADR-033: 初回導入は、取得した ai-dso の `sync.sh init` で行い、取り込み先の既存のファイルは上書きしない

- 状態: 採用
- 背景: 初回導入の時点では、取り込み先に同期のスクリプトも skill もない。人間が URL と版を指定して AI に導入を指示する使い方を想定する。
- 選択肢:
  1. 取得した ai-dso の `sync.sh init` でファイルを配置する
  2. AI が `adoption.md` を読み、ファイルを1つずつ手作業でコピーする
  3. 人間が同期の skill・スクリプトを先に手作業で取り込み先に置く
- 決定: 1。2 は配置の漏れ・誤りが起きやすく、どのファイルをどの版から取り込んだかが残らない。3 は人間の手間が大きい。既存の `adapt` のファイルは上書きせず、内容の違う `sync`・`seed` のファイルがあれば何も変更せずに失敗する。こうして、取り込み先の既存の設定を、承認なしに失わないようにする。
- 影響: 初回導入では、取得したスクリプトを実行することになる。版の指定とコミット SHA の照合で、実行するコードを人間が指定したものに限る。

## 実施記録

### 行ったこと

- 版の管理: `CHANGELOG.md` を作り、`v1.0.0` の項目を「未リリース」として下書きした。タグは未作成（PR のマージ後に管理者が付ける）。
- manifest: `.ai-dso/manifest.tsv` を作った。分類の最終的な割り当ては次のとおり（`apps/`・`infra/`・`.devcontainer/`・`docs/` の requirement・spec・test・wiki、ルートの `README.md`・`LICENSE`・`CHANGELOG.md` は配らない）。
  - sync: `ai-dso/`、`docs/security/base-sec/`、`docs/plan/_template.md`、`scripts/security-review/`、`scripts/ai-dso-sync/`、`scripts/setup.sh`、`scripts/setup-labels.sh`、`.githooks/`、`.claude/hooks/`、`.claude/skills/pre-commit-security-review/`、`.claude/skills/ai-dso-sync/`、`tests/security-review/`、`tests/ai-dso-sync/`、`.github/workflows/pr-review-record.yml`、`.github/workflows/ai-dso-sync-check.yml`、`.ai-dso/manifest.tsv`
  - adapt: `AGENTS.md`、`CLAUDE.md`、`SECURITY.md`、`.claude/settings.json`、`.github/workflows/security.yml`、`.github/ISSUE_TEMPLATE/`、`.github/pull_request_template.md`、`.github/labels.json`、`.github/dependabot.yml`、`.gitignore`、`.shellcheckrc`、`.semgrepignore`
  - seed: `docs/security/README.md`、`docs/security/pj-sec/`、`tests/README.md`
- 固有の値の除去: `pr-summary.sh` の既定の比較先を `origin/HEAD` にした（取れない場合は引数を求めて終了）。sync のほかのスクリプト・hooks・テストには、ブランチ名・`apps/` への依存はなかった。
- スクリプト: `scripts/ai-dso-sync/sync.sh`（`check`・`init`・`apply`・`apply-base-sec`）と `fetch.sh` を作った。URL は https・ssh・絶対パスだけを許可し、`fetch.sh` は取得したのがタグであることと、`lock` のコミット SHA との一致を確かめる。
- ワークフロー `ai-dso-sync-check.yml`、skill `/ai-dso-sync`、手順書 `adoption.md`、テスト `tests/ai-dso-sync/run-tests.sh`（72 件）を作り、セキュリティ CI の #5 に追加した。
- `AGENTS.md` に「ai-dso から取り込んだファイル」の節を、ルートの `README.md`・`tests/README.md`・`ai-dso/methods/develop/README.md`・`security-ci.md` に一覧と説明を追加した。

### 確認したこと

- ShellCheck（リポジトリのすべての `*.sh` と `.githooks/`）: 指摘なし。ワークフローの `run:` の部分も ShellCheck で確認した。actionlint・zizmor は手元にないため、CI の #6 で確認する。
- `tests/security-review/run-tests.sh`: 81 件すべて成功。`tests/ai-dso-sync/run-tests.sh`: 72 件すべて成功。
- コミット前セキュリティレビューで、取得した ai-dso の中のシンボリックリンクをたどってコピーする問題（Medium。ai-dso が乗っ取られた場合に、手元の任意のファイルが取り込み先に書き込まれうる）を指摘されたため、ai-dso 側にシンボリックリンクがあれば何も変更せずに失敗するようにし、テストを追加した。あわせて、取り込み先で `.ai-dso/` と `sync` のファイルを CODEOWNERS の対象にすることを `adoption.md` に追記した（`lock` の取得元の書き換えによる検出の回避への対策）。
- 実際の manifest での初回導入: 使い捨てのリポジトリに `init` で導入し、74 件の配置、既存の `AGENTS.md` を上書きしないこと、base-sec を配置せず `check` が配置漏れとして報告すること、配置したファイルだけで `tests/security-review/run-tests.sh` が成功することを確認した。
- この確認では、AI が `CLAUDECODE` を外して `apply-base-sec` を実行することはしなかった（使い捨てのリポジトリでも、AI が base-sec の取り込みの制限を外すことになるため）。`apply-base-sec` の動作は、テストの中で人間の実行を模して確認している。

### 計画との差分

- `docs/plan/README.md` は seed にしなかった。ai-dso の計画の一覧が入っているため、初回導入で AI が「計画の一覧」を空にして作る手順を `adoption.md` に書いた。
- `tests/README.md` を seed に加えた（配る2つのテストだけを載せているため）。
- ルートの `README.md` に、既存のリポジトリへの導入の案内を1行追加した。

### 残った課題

- `v1.0.0` のタグ: PR のマージ後に、管理者（mizusawa）が `CHANGELOG.md` の「未リリース」を版と日付の見出しに変えてから付ける。
- base-sec の BS-PROC-05 と `security-ci.md` の「限界と補完策」に挙げているセキュリティの仕組みのパスに、`scripts/ai-dso-sync/` は入っていない。base-sec の変更は責任者の承認が必要なため、本計画では変えていない。必要なら別途判断する。
- 手法ドキュメントにある ai-dso の ADR へのリンクは、取り込み先では切れる（`adoption.md` に注記した）。
- 検出用のワークフローは、ai-dso が public になるまで取り込み先で動かない。public にする前に、履歴を含めて内部情報・シークレットがないかを確認する。

## 計画の変更履歴

| 日付 | 変更内容 | 承認 |
| --- | --- | --- |
| 2026-12-14 | 初回導入（`sync.sh init`、4-2 の初回導入の流れ、`adoption.md` の AI への指示例と手順、テスト、ADR-033）を追加 | mizusawa |
