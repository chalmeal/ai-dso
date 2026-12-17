#!/usr/bin/env bash
# ai-dso: セキュリティの仕組み（git hooks・Claude Code hook・CI 用スクリプト）の回帰テスト
#
# 使い方: tests/security-review/run-tests.sh [<リポジトリのルート>]
#
# 一時ディレクトリに使い捨てのリポジトリを作り、本リポジトリのスクリプトと hooks をコピーして検証する。
# 本リポジトリ自体の状態（ステージ・レビュー記録・履歴）には触れない。
# 必要なコマンド: bash, git, jq
set -uo pipefail

SRC="$(cd "${1:-$(dirname "$0")/../..}" && pwd)"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/aidso-test.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
cd "$WORK" || exit 1

git init -q -b main
git config user.name "test-user"
git config user.email "test@example.invalid"
git config commit.gpgsign false
mkdir -p scripts .claude docs/other
cp -R "$SRC/scripts/security-review" scripts/
cp -R "$SRC/.githooks" .
cp -R "$SRC/.claude/hooks" .claude/
git config core.hooksPath .githooks
BS=docs/security/base-sec

pass=0
fail=0
check() { # <名前> <期待値> <実際の値>（終了コード、または hook の判定 deny / allow）
  if [ "$2" = "$3" ]; then
    echo "  OK   $1"
    pass=$((pass + 1))
  else
    echo "  NG   $1 (expected=$2 actual=$3)"
    fail=$((fail + 1))
  fi
}
review() { echo "test report" | scripts/security-review/record.sh pass >/dev/null 2>&1; }
commit() { review; git commit -q -m "$1" >/dev/null 2>&1; }
last_msg() { git log -1 --format=%B; }
hook() { # Claude Code hook に JSON を渡し、deny / allow を出力する
  local out
  out="$(CLAUDE_PROJECT_DIR="$WORK" bash .claude/hooks/require-security-review.sh <<< "$1" 2>&1)"
  if grep -q '"deny"' <<< "$out"; then echo deny; else echo allow; fi
}
# コマンドは標準入力で jq に渡す（Linux では1引数あたり 128KB の上限があり、長大なコマンドを --arg で渡せない）
bash_json() { printf '%s' "$1" | jq -Rs '{tool_name:"Bash",tool_input:{command:.}}'; }
edit_json() { jq -n --arg p "$WORK/$1" --arg o "$2" --arg n "$3" '{tool_name:"Edit",tool_input:{file_path:$p,old_string:$o,new_string:$n}}'; }
write_json() { jq -n --arg p "$WORK/$1" --arg c "$2" '{tool_name:"Write",tool_input:{file_path:$p,content:$c}}'; }
# base-sec のテスト用文書（変更者・承認者が空欄の行を含む）
fixture_doc() {
  cat > "$1" <<'EOF'
# テスト用の基準

## 1. 開発プロセス

- 本文

## 変更履歴

| 日付 | 変更者 | 承認者 | 変更内容 |
| --- | --- | --- | --- |
| 2026-12-08 |  |  | 初版作成 |
EOF
}
# 人間（変更者）による変更履歴への記入を模擬する
human_row() { printf '| %s | %s | %s | %s |\n' "$2" "$3" "$4" "$5" >> "$1"; }

echo "== 0. 初期コミット（base-sec 以外） =="
git add scripts .githooks .claude
commit "init"; check "初期コミット" 0 $?
INIT="$(git rev-parse HEAD)"

echo "== A. base-sec 以外の変更 =="
echo a > docs/other/a.md; git add docs/other/a.md
commit "other"; check "レビューのみでコミット可" 0 $?
grep -q Base-Sec-Approved-By <<< "$(last_msg)"; check "承認トレーラーなし" 1 $?
grep -q "^Security-Review: $(git rev-parse 'HEAD^{tree}')$" <<< "$(last_msg)"; check "Security-Review にツリーハッシュ" 0 $?
BEFORE_BS="$(git rev-parse HEAD)"

echo "== B. base-sec 新規作成（変更者・承認者が空欄） =="
mkdir -p "$BS"; fixture_doc "$BS/README.md"; fixture_doc "$BS/baseline.md"; git add "$BS"
scripts/security-review/base-sec-status.sh >/dev/null; check "状態確認: 未承認で終了コード 1" 1 $?
commit "base-sec blank"; check "空欄のままではコミット拒否" 1 $?
AIDSO_SKIP_SECURITY_REVIEW=emergency git commit -q -m skip >/dev/null 2>&1; check "緊急スキップでも拒否" 1 $?
check "Claude hook: commit を拒否" deny "$(hook "$(bash_json 'git commit -m "x"')")"

echo "== Claude hook: 回避の禁止 =="
check "--no-verify を拒否" deny "$(hook "$(bash_json 'git commit --no-verify -m x')")"
check "-n を拒否" deny "$(hook "$(bash_json 'git commit -nm x')")"
check "緊急スキップの使用を拒否" deny "$(hook "$(bash_json 'AIDSO_SKIP_SECURITY_REVIEW=x git commit -m y')")"
check "-a を拒否" deny "$(hook "$(bash_json 'git commit -am x')")"
long_msg="$(head -c 300000 /dev/zero | tr '\0' 'x')"
check "長大なコマンドでも --no-verify を拒否" deny "$(hook "$(bash_json "git commit --no-verify -m $long_msg")")"

echo "== Claude hook: AI による変更履歴の記入 =="
check "空欄の行の追加は許可" allow "$(hook "$(edit_json "$BS/baseline.md" '| 2026-12-08 |  |  | 初版作成 |' "$(printf '| 2026-12-08 |  |  | 初版作成 |\n| 2026-12-24 |  |  | 項目追加 |')")")"
check "既存行への記入（部分一致の Edit）を拒否" deny "$(hook "$(edit_json "$BS/baseline.md" '|  |  | 初版作成 |' '| 佐藤 | 鈴木 | 初版作成 |')")"
check "承認者のみの記入も拒否" deny "$(hook "$(edit_json "$BS/baseline.md" '|  |  | 初版作成 |' '|  | 鈴木 | 初版作成 |')")"
check "本文の編集は許可" allow "$(hook "$(edit_json "$BS/baseline.md" '## 1. 開発プロセス' '## 1. 開発プロセス（改）')")"
check "Write での記入済み行の追加を拒否" deny "$(hook "$(write_json "$BS/baseline.md" "$(cat "$BS/baseline.md"; echo '| 2026-12-24 | 佐藤 | 鈴木 | 追加 |')")")"
check "MultiEdit での記入を拒否" deny "$(hook "$(jq -n --arg p "$WORK/$BS/README.md" '{tool_name:"MultiEdit",tool_input:{file_path:$p,edits:[{old_string:"初版作成",new_string:"初版作成 "},{old_string:"|  |  | 初版作成  |",new_string:"| 佐藤 | 鈴木 | 初版作成 |"}]}}')")"
check "新規ファイルへの記入済み行を拒否" deny "$(hook "$(write_json "$BS/new.md" "$(printf '# x\n\n## 変更履歴\n\n| 日付 | 変更者 | 承認者 | 変更内容 |\n| --- | --- | --- | --- |\n| 2026-12-24 | 佐藤 | 鈴木 | 新規 |\n')")")"
check "base-sec 以外のファイルは対象外" allow "$(hook "$(write_json "docs/other/t.md" "$(printf '## 変更履歴\n| 2026-12-24 | 佐藤 | 鈴木 | x |\n')")")"
check "レビュー記録の直接作成を拒否" deny "$(hook "$(write_json ".git/ai-dso/security-reviews/t.md" x)")"

echo "== C. 人間が記入（片方のファイルのみ） =="
human_row "$BS/baseline.md" 2026-12-08 佐藤 鈴木 初版作成; git add "$BS"
commit "only baseline"; check "README.md が未記入ならコミット拒否" 1 $?

echo "== D. 人間が両方に記入 =="
human_row "$BS/README.md" 2026-12-08 佐藤 鈴木 初版作成; git add "$BS"
scripts/security-review/base-sec-status.sh >/dev/null; check "状態確認: 承認済みで終了コード 0" 0 $?
review; check "Claude hook: 記入済みなら commit 許可" allow "$(hook "$(bash_json 'git commit -m "x"')")"
commit "base-sec approved"; check "記入済みならコミット可" 0 $?
grep -q '^Base-Sec-Approved-By: 鈴木$' <<< "$(last_msg)"; check "承認者トレーラーの付与" 0 $?

echo "== E. 記入済みの既存行は AI が削除・変更できない =="
check "記入済み行の削除を拒否" deny "$(hook "$(edit_json "$BS/baseline.md" '| 2026-12-08 | 佐藤 | 鈴木 | 初版作成 |' '')")"
check "記入済み行の承認者の書き換えを拒否" deny "$(hook "$(edit_json "$BS/baseline.md" '| 佐藤 | 鈴木 | 初版作成 |' '| 佐藤 | 田中 | 初版作成 |')")"

echo "== F. 新しい行を追加せずに本文を変更 =="
echo "- 追加の要件" >> "$BS/baseline.md"; git add "$BS"
commit "no new row"; check "過去の行だけではコミット拒否" 1 $?

echo "== G. 不完全な行 =="
human_row "$BS/baseline.md" 12/24 佐藤 鈴木 要件追加; git add "$BS"
commit "bad date"; check "日付の形式が不正なら拒否" 1 $?
human_row "$BS/baseline.md" 2026-12-24 佐藤 "" 要件追加; git add "$BS"
commit "no approver"; check "承認者が空欄なら拒否" 1 $?
human_row "$BS/baseline.md" 2026-12-24 佐藤 鈴木 ""; git add "$BS"
commit "no summary"; check "変更内容が空欄なら拒否" 1 $?
human_row "$BS/baseline.md" 2026-12-24 佐藤 高橋 要件追加; git add "$BS"
commit "complete"; check "完全な行があればコミット可" 0 $?
grep -q '^Base-Sec-Approved-By: 高橋$' <<< "$(last_msg)"; check "今回の承認者がトレーラーに付与" 0 $?

echo "== H. ファイル削除・Markdown 以外 =="
git rm -q "$BS/baseline.md"; commit "delete"; check "削除時に README.md 未記入なら拒否" 1 $?
human_row "$BS/README.md" 2026-12-25 佐藤 鈴木 "baseline.md を削除"; git add "$BS"
commit "delete with row"; check "README.md に記入すれば削除をコミット可" 0 $?
echo x > "$BS/data.json"; git add "$BS"; commit "json"; check "Markdown 以外の追加は README.md の記入が必要" 1 $?
git reset -q HEAD -- "$BS/data.json"; rm -f "$BS/data.json"
APPROVED="$(git rev-parse HEAD)"

echo "== I. CI: PR 範囲での base-sec 承認確認 =="
scripts/security-review/base-sec-status.sh "$INIT" "$APPROVED" >/dev/null; check "承認済みの範囲は終了コード 0" 0 $?
scripts/security-review/base-sec-status.sh "$INIT" "$BEFORE_BS" >/dev/null; check "base-sec の変更がない範囲は終了コード 0" 0 $?
echo "- hooks を回避した変更" >> "$BS/README.md"; git add "$BS"
git commit -q --no-verify -m "bypass base-sec" >/dev/null 2>&1
BYPASS="$(git rev-parse HEAD)"
scripts/security-review/base-sec-status.sh "$APPROVED" "$BYPASS" >/dev/null; check "hooks を回避した未記入の変更を検出（範囲より前の記入は承認にならない）" 1 $?
scripts/security-review/base-sec-status.sh "$INIT" "$BYPASS" >/dev/null; check "範囲全体で記入済みの行があれば承認（PR 単位で判定）" 0 $?
scripts/security-review/base-sec-status.sh "$INIT" >/dev/null 2>&1; check "引数の誤り（終了コード 64）" 64 $?
scripts/security-review/base-sec-status.sh "$INIT" no-such-rev >/dev/null 2>&1; check "不正なリビジョン（終了コード 64）" 64 $?
git reset -q --hard "$APPROVED"

echo "== J. CI: コミット前レビューの実施確認（Security-Review トレーラー） =="
scripts/security-review/ci-check-trailers.sh "$INIT" "$APPROVED" >/dev/null; check "hooks を経たコミットのみなら成功" 0 $?
echo b > docs/other/b.md; git add docs/other/b.md; git commit -q --no-verify -m "no review" >/dev/null 2>&1
out="$(scripts/security-review/ci-check-trailers.sh "$APPROVED" HEAD)"; check "トレーラーのないコミットはエラー" 1 $?
grep -q '^::error title=Security-Review なし::' <<< "$out"; check "エラーのアノテーションを出力" 0 $?
git reset -q --hard "$APPROVED"
echo c > docs/other/c.md; git add docs/other/c.md
AIDSO_SKIP_SECURITY_REVIEW="障害対応" git commit -q -m "skipped" >/dev/null 2>&1
out="$(scripts/security-review/ci-check-trailers.sh "$APPROVED" HEAD)"; check "緊急スキップは警告のみ（成功）" 0 $?
grep -q '^::warning title=レビューをスキップ::' <<< "$out"; check "スキップの警告を出力" 0 $?
echo d > docs/other/d.md; git add docs/other/d.md
GIT_AUTHOR_EMAIL="49699333+dependabot[bot]@users.noreply.github.com" git commit -q --no-verify -m "ci: bump actions" >/dev/null 2>&1
out="$(scripts/security-review/ci-check-trailers.sh "$APPROVED" HEAD)"; check "Dependabot のコミットは警告のみ（成功）" 0 $?
grep -q '^::warning title=Dependabot のコミット::' <<< "$out"; check "Dependabot の警告を出力" 0 $?
git switch -q -c side "$APPROVED"; echo e > docs/other/e.md; git add docs/other/e.md; commit "side"
SIDE="$(git rev-parse HEAD)"
git switch -q main; git merge -q --no-ff --no-verify -m "merge side" side >/dev/null 2>&1
grep -q Security-Review <<< "$(last_msg)"; check "（前提）マージコミットにトレーラーなし" 1 $?
scripts/security-review/ci-check-trailers.sh "$APPROVED" HEAD >/dev/null; check "マージコミットは対象外（成功）" 0 $?
git reset -q --hard "$APPROVED"; echo f > docs/other/f.md; git add docs/other/f.md; commit "base for pick"
git cherry-pick "$SIDE" >/dev/null 2>&1
out="$(scripts/security-review/ci-check-trailers.sh "$APPROVED" HEAD)"; check "cherry-pick で内容が変わったコミットは警告のみ" 0 $?
grep -q '^::warning title=レビュー後に内容が変化::' <<< "$out"; check "内容変化の警告を出力" 0 $?
git commit -q --no-verify --allow-empty -m "empty" >/dev/null 2>&1
scripts/security-review/ci-check-trailers.sh "$APPROVED" HEAD >/dev/null; check "内容の変更がないコミットは対象外" 0 $?
echo h > docs/other/h.md; git add docs/other/h.md; git commit -q --no-verify -m $'evil\n\n::error::injected' >/dev/null 2>&1
echo g > docs/other/g.md; git add docs/other/g.md; git commit -q --no-verify -m '%0A::error::x' >/dev/null 2>&1
out="$(scripts/security-review/ci-check-trailers.sh "$APPROVED" HEAD)"
grep -q '%250A::error::x' <<< "$out"; check "コミットメッセージ内の % をエスケープ" 0 $?
grep -q 'injected' <<< "$out"; check "コミットメッセージの本文は出力しない" 1 $?
injected=1; [ "$(grep -c '^::' <<< "$out")" = "$(grep -cE '^::(error|warning) title=' <<< "$out")" ] && injected=0
check "コミットメッセージからアノテーションを注入できない" 0 "$injected"

echo "== K. プロンプトの認証情報検査（UserPromptSubmit hook） =="
# 判定は終了コード（2 = 送信を止める、0 = 送信する）
prompt_hook() { CLAUDE_PROJECT_DIR="$WORK" bash .claude/hooks/block-secrets-in-prompt.sh <<< "$1" >/dev/null 2>&1; echo $?; }
prompt_json() { printf '%s' "$1" | jq -Rs '{hook_event_name:"UserPromptSubmit",prompt:.}'; }
# 検出対象の文字列は、このファイル自体がシークレットスキャンに検出されないよう分割して組み立てる
fake_aws="AK""IAABCDEFGHIJKLMNOP"
fake_ant="sk-""ant-api03-abcdefghijklmnopqrstuvwxyz"
fake_gh="gh""p_abcdefghijklmnopqrstuvwxyz0123456789"
fake_pem_header="-----BEGIN RSA PRIV""ATE KEY-----"
check "通常のプロンプトは送信する" 0 "$(prompt_hook "$(prompt_json 'このエラーの原因を調べて')")"
check "AWS アクセスキーを止める" 2 "$(prompt_hook "$(prompt_json "キーは $fake_aws です")")"
check "Anthropic API キーを止める" 2 "$(prompt_hook "$(prompt_json "$fake_ant")")"
check "GitHub トークンを止める" 2 "$(prompt_hook "$(prompt_json "token=$fake_gh")")"
check "複数行の秘密鍵を止める" 2 "$(prompt_hook "$(prompt_json "$(printf '鍵です\n%s\nMIIEow\n' "$fake_pem_header")")")"
check "PGP 秘密鍵を止める" 2 "$(prompt_hook "$(prompt_json "-----BEGIN PGP PRIV""ATE KEY BLOCK-----")")"
check "秘密鍵の話題に触れただけでは止めない" 0 "$(prompt_hook "$(prompt_json 'BEGIN PRIVATE KEY で始まるファイルを .gitignore に入れて')")"
check "長大なプロンプトの末尾の認証情報も止める" 2 "$(prompt_hook "$(prompt_json "$(printf 'x%.0s' $(seq 1 300000)) $fake_aws")")"
check "入力を解析できない場合は止める" 2 "$(prompt_hook 'not json')"
out="$(CLAUDE_PROJECT_DIR="$WORK" bash .claude/hooks/block-secrets-in-prompt.sh <<< "$(prompt_json "$fake_ant")" 2>&1)"
grep -qF -- "$fake_ant" <<< "$out"; check "警告に検出した値を含めない" 1 $?

echo "== L. PR 本文のセキュリティレビュー記載（pr-summary.sh / ci-check-pr-body.sh） =="
git reset -q --hard "$APPROVED"
echo l1 > docs/other/l1.md; git add docs/other/l1.md; commit "l1"
L1_TREE="$(git rev-parse 'HEAD^{tree}')"
echo l2 > docs/other/l2.md; git add docs/other/l2.md; commit "l2"
L2_TREE="$(git rev-parse 'HEAD^{tree}')"
summary="$(scripts/security-review/pr-summary.sh "$APPROVED" HEAD)"; check "本文の生成" 0 $?
grep -q '^## セキュリティレビュー$' <<< "$summary"; check "節の見出しを出力" 0 $?
grep -qF "${L1_TREE:0:12}" <<< "$summary" && grep -qF "${L2_TREE:0:12}" <<< "$summary"; check "各コミットのレビューのハッシュを出力" 0 $?
grep -q '^test report$' <<< "$summary"; check "記録の本文を出力" 0 $?
grep -qE '^- (tree|files):' <<< "$summary"; check "記録のメタデータは出力しない" 1 $?
scripts/security-review/ci-check-pr-body.sh "$APPROVED" HEAD <<< "$(printf '## 概要\n\nx\n\n%s\n\n## テスト計画\n- [x] y\n' "$summary")" >/dev/null; check "生成した本文は合格" 0 $?
scripts/security-review/ci-check-pr-body.sh "$APPROVED" HEAD <<< "${summary//$'\n'/$'\r\n'}" >/dev/null; check "改行が CRLF の本文も合格" 0 $?
scripts/security-review/ci-check-pr-body.sh "$APPROVED" HEAD <<< '## 概要' >/dev/null; check "節がない本文は失敗" 1 $?
scripts/security-review/ci-check-pr-body.sh "$APPROVED" HEAD <<< "$(grep -vF "${L2_TREE:0:12}" <<< "$summary")" >/dev/null; check "コミットの記載漏れは失敗" 1 $?
scripts/security-review/ci-check-pr-body.sh "$APPROVED" HEAD <<< "$(printf '## セキュリティレビュー\n\nなし\n\n## 補足\n%s\n%s\n' "${L1_TREE:0:12}" "${L2_TREE:0:12}")" >/dev/null; check "節の外にあるハッシュは数えない" 1 $?
echo l3 > docs/other/l3.md; git add docs/other/l3.md; git commit -q --no-verify -m "l3 no review" >/dev/null 2>&1
scripts/security-review/ci-check-pr-body.sh "$APPROVED" HEAD <<< "$summary" >/dev/null; check "トレーラーのないコミットは対象外（#2 で検出）" 0 $?
out="$(scripts/security-review/ci-check-pr-body.sh "$APPROVED" HEAD <<< $'## x\n::error::injected' 2>&1)"
grep -q 'injected' <<< "$out"; check "PR 本文を出力しない" 1 $?

echo "== M. 取り込み先の git hooks（.githooks.local/） =="
git reset -q --hard "$APPROVED"
MARK="$(git rev-parse --absolute-git-dir)/aidso-test-marks"; mkdir -p "$MARK"
REMOTE="$(git rev-parse --absolute-git-dir)/aidso-test-remote.git"; git init -q --bare "$REMOTE"
git remote add origin "$REMOTE"
LH=.githooks.local
lh() { # <フック名> <本体>：取り込み先のフックを作る（実行権限付き）
  mkdir -p "$LH"; printf '#!/usr/bin/env bash\n%s\n' "$2" > "$LH/$1"; chmod +x "$LH/$1"
}
marked() { if [ -e "$MARK/$1" ]; then echo yes; else echo no; fi; }
clear_marks() { find "$MARK" -maxdepth 1 -type f -delete; }
push_rc() { git push -q origin HEAD:refs/heads/main >/dev/null 2>&1; echo $?; }
prepush_rc() { .githooks/pre-push origin "$REMOTE" </dev/null >/dev/null 2>&1; echo $?; }

check "取り込み先のフックがなければ push できる" 0 "$(push_rc)"
mkdir -p "$LH"
check "空の .githooks.local/ でも push できる" 0 "$(prepush_rc)"
echo m1 > docs/other/m1.md; git add docs/other/m1.md; commit "m1"
check "取り込み先のフックがなければコミットできる（従来どおり）" 0 $?
lh pre-push "printf '%s\n' \"\$@\" > '$MARK/args'; cat > '$MARK/stdin'"
check "取り込み先の pre-push に委ねる" 0 "$(push_rc)"
check "  引数を渡す" "origin $REMOTE" "$(paste -sd' ' "$MARK/args")"
grep -q " refs/heads/main " "$MARK/stdin"; check "  標準入力を渡す" 0 $?
lh pre-push "exit 3"
check "取り込み先の終了コードをそのまま返す" 3 "$(prepush_rc)"
echo m2 > docs/other/m2.md; git add docs/other/m2.md; commit "m2"
check "取り込み先が失敗したら push を止める" 1 "$(push_rc)"
mkdir -p "$MARK/evil"; printf '#!/usr/bin/env bash\ntouch %s/evil-ran\n' "$MARK" > "$MARK/evil/pre-push"; chmod +x "$MARK/evil/pre-push"
lh pre-push "touch '$MARK/local-ran'"; clear_marks
AIDSO_LOCAL_HOOKS_DIR="$MARK/evil" GIT_HOOKS_DIR="$MARK/evil" .githooks/pre-push origin "$REMOTE" </dev/null >/dev/null 2>&1
check "環境変数で委ねる先を変えられない" "no yes" "$(marked evil-ran) $(marked local-ran)"
chmod -x "$LH/pre-push"
check "実行権限がなければ失敗" 1 "$(prepush_rc)"
rm "$LH/pre-push"; ln -s "$MARK/evil/pre-push" "$LH/pre-push"; clear_marks
check "フックがシンボリックリンクなら失敗" 1 "$(prepush_rc)"
check "  リンク先は実行しない" no "$(marked evil-ran)"
rm "$LH/pre-push"; ln -s "$MARK/nowhere" "$LH/pre-push"
check "リンク先のないシンボリックリンクも失敗" 1 "$(prepush_rc)"
rm "$LH/pre-push"; mkdir "$LH/pre-push"
check "通常のファイルでなければ失敗" 1 "$(prepush_rc)"
rmdir "$LH/pre-push"; mv "$LH" "$MARK/realdir"; ln -s "$MARK/realdir" "$LH"
check ".githooks.local/ がシンボリックリンクなら失敗" 1 "$(prepush_rc)"
rm "$LH"; rm -rf "$MARK/realdir"; mkdir -p "$LH"

lh pre-commit "touch '$MARK/pre-commit-ran'"; clear_marks
echo m3 > docs/other/m3.md; git add docs/other/m3.md; commit "m3"
check "取り込み先の pre-commit に委ねる" "0 yes" "$? $(marked pre-commit-ran)"
clear_marks
echo m4 > docs/other/m4.md; git add docs/other/m4.md; git commit -q -m "unreviewed" >/dev/null 2>&1
check "成功するだけの取り込み先のフックでも、未レビューはコミットできない" "1 no" "$? $(marked pre-commit-ran)"
echo "key=$fake_aws" > docs/other/m4.md; git add docs/other/m4.md; commit "secret"
check "シークレットはコミットできない（取り込み先のフックは実行しない）" "1 no" "$? $(marked pre-commit-ran)"
git reset -q --hard HEAD
echo "- 未承認の変更" >> "$BS/README.md"; git add "$BS"; commit "base-sec unapproved"
check "base-sec の未承認の変更はコミットできない" "1 no" "$? $(marked pre-commit-ran)"
AIDSO_SKIP_SECURITY_REVIEW="test" git commit -q -m "skip base-sec" >/dev/null 2>&1
check "  緊急スキップでも同じ" "1 no" "$? $(marked pre-commit-ran)"
git reset -q --hard HEAD
lh pre-commit "echo extra > docs/other/extra.md; git add docs/other/extra.md"
echo m5 > docs/other/m5.md; git add docs/other/m5.md; commit "index changed"
check "取り込み先のフックがステージを変えたら失敗" 1 $?
git reset -q --hard HEAD; rm -f docs/other/extra.md
lh pre-commit "exit 4"
echo m6 > docs/other/m6.md; git add docs/other/m6.md; review
.githooks/pre-commit >/dev/null 2>&1; check "取り込み先の pre-commit が失敗したらその終了コードを返す" 4 $?
lh pre-commit "touch '$MARK/pre-commit-ran'; exit 5"; clear_marks
AIDSO_SKIP_SECURITY_REVIEW="test" git commit -q -m "skip" >/dev/null 2>&1
check "緊急スキップでも取り込み先の pre-commit は実行する" "1 yes" "$? $(marked pre-commit-ran)"
chmod -x "$LH/pre-commit"; commit "not executable"
check "取り込み先の pre-commit に実行権限がなければ失敗" 1 $?
rm "$LH/pre-commit"

lh commit-msg "cp \"\$1\" '$MARK/msg'; printf 'rewritten\n\nSecurity-Review: forged\n' > \"\$1\""
commit "m6 message"
check "取り込み先の commit-msg に委ねる" "0 m6 message" "$? $(head -1 "$MARK/msg")"
grep -q "^Security-Review: $(git rev-parse 'HEAD^{tree}')$" <<< "$(last_msg)"
check "取り込み先のフックでトレーラーを消せない" 0 $?
grep -q "forged" <<< "$(last_msg)"; check "  偽のトレーラーは上書きされる" 1 $?
lh commit-msg "exit 1"
echo m7 > docs/other/m7.md; git add docs/other/m7.md; commit "rejected"
check "取り込み先の commit-msg が失敗したらコミットしない" 1 $?
rm -rf "$LH"

echo
echo "結果: OK=${pass} NG=${fail}"
[ "$fail" -eq 0 ]
