#!/usr/bin/env bash
# ai-dso: 取り込み先との同期の仕組み（scripts/ai-dso-sync/）の回帰テスト
#
# 使い方: tests/ai-dso-sync/run-tests.sh [<リポジトリのルート>]
#
# 一時ディレクトリに、ai-dso 役と取り込み先役の使い捨てのリポジトリを作って検証する。本リポジトリには触れない。
# 必要なコマンド: bash, git
set -uo pipefail

SRC="$(cd "${1:-$(dirname "$0")/../..}" && pwd)"
SYNC="$SRC/scripts/ai-dso-sync/sync.sh"
FETCH="$SRC/scripts/ai-dso-sync/fetch.sh"
WORK="$(cd "$(mktemp -d "${TMPDIR:-/tmp}/aidso-sync-test.XXXXXX")" && pwd -P)"
trap 'rm -rf "$WORK"' EXIT
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1

pass=0
fail=0
check() { # <名前> <期待値> <実際の値>
  if [ "$2" = "$3" ]; then
    echo "  OK   $1"
    pass=$((pass + 1))
  else
    echo "  NG   $1 (expected=$2 actual=$3)"
    fail=$((fail + 1))
  fi
}
gitinit() { # <ディレクトリ>
  git init -q -b main "$1"
  git -C "$1" config user.name "test-user"
  git -C "$1" config user.email "test@example.invalid"
  git -C "$1" config commit.gpgsign false
  git -C "$1" config tag.gpgsign false
}
put() { mkdir -p "$(dirname "$1")"; printf '%s\n' "$2" > "$1"; }
exists() { if [ -e "$1" ]; then echo yes; else echo no; fi; }
rc() { "$@" >/dev/null 2>&1; echo $?; }
nocc() { env -u CLAUDECODE "$@"; } # 人間が実行する場合（Claude Code の外）

# --- ai-dso 役のリポジトリ（v1.0.0 と v1.1.0） ------------------------------
UP="$WORK/upstream"
gitinit "$UP"
cd "$UP" || exit 1
put .ai-dso/manifest.tsv "$(printf '# test\nsync\tmethods/\nsync\tdocs/security/base-sec/\nsync\ttool.sh\nsync\t.githooks/\nsync\t.ai-dso/manifest.tsv\nadapt\tAGENTS.md\nadapt\t.github/workflows/security.yml\nseed\tdocs/security/pj-sec/')"
put methods/a.md "a v1"
put methods/b.md "b v1"
put tool.sh "echo tool"; chmod +x tool.sh
put .githooks/pre-commit "echo hook"; chmod +x .githooks/pre-commit
put docs/security/base-sec/baseline.md "base v1"
put AGENTS.md "agents v1"
put .github/workflows/security.yml "ci v1"
put docs/security/pj-sec/project.md "pj template"
put README.md "not distributed"
git add -A && git commit -q -m v1 && git tag -a v1.0.0 -m v1.0.0
V1="$(git rev-parse HEAD)"
put methods/a.md "a v2"
git rm -q methods/b.md
put methods/c.md "c v2"
put AGENTS.md "agents v2"
put docs/security/base-sec/baseline.md "base v2"
git rm -q tool.sh
put .ai-dso/manifest.tsv "$(printf '# test\nsync\tmethods/\nsync\tdocs/security/base-sec/\nsync\t.githooks/\nsync\t.ai-dso/manifest.tsv\nadapt\tAGENTS.md\nadapt\t.github/workflows/security.yml\nseed\tdocs/security/pj-sec/')"
git add -A && git commit -q -m v2 && git tag -a v1.1.0 -m v1.1.0
V2="$(git rev-parse HEAD)"
git clone -q --branch v1.0.0 "$UP" "$WORK/up-v1" 2>/dev/null
git clone -q --branch v1.1.0 "$UP" "$WORK/up-v2" 2>/dev/null

# --- 取り込み先役のリポジトリ ----------------------------------------------
TG="$WORK/target"
gitinit "$TG"
cd "$TG" || exit 1
put AGENTS.md "target own rules"
put README.md "target"
git add -A && git commit -q -m init

echo "== A. 初回導入（init） =="
check "コミット SHA が違えば失敗" 1 "$(rc "$SYNC" init "$WORK/up-v1" "$UP" v1.0.0 "$V2")"
check "不正な URL は失敗" 64 "$(rc "$SYNC" init "$WORK/up-v1" 'ext::sh -c touch% /tmp/pwned' v1.0.0 "$V1")"
check "不正な版は失敗" 64 "$(rc "$SYNC" init "$WORK/up-v1" "$UP" 1.0 "$V1")"
put methods/a.md "target own a"
check "内容の違う sync のファイルがあれば失敗" 1 "$(rc "$SYNC" init "$WORK/up-v1" "$UP" v1.0.0 "$V1")"
check "  失敗したときは何も配置しない" no "$(exists methods/b.md)"
check "  失敗したときは lock を作らない" no "$(exists .ai-dso/lock)"
rm methods/a.md
put methods/own.md "own"
check "sync のディレクトリに ai-dso にないファイルがあれば失敗" 1 "$(rc "$SYNC" init "$WORK/up-v1" "$UP" v1.0.0 "$V1")"
rm -r methods
put docs/security/pj-sec/project.md "target pj"
check "内容の違う seed のファイルがあれば失敗" 1 "$(rc "$SYNC" init "$WORK/up-v1" "$UP" v1.0.0 "$V1")"
rm -r docs
put .githooks/pre-push "target own hook"; chmod +x .githooks/pre-push
check "sync の .githooks/ に独自のフックがあれば失敗" 1 "$(rc "$SYNC" init "$WORK/up-v1" "$UP" v1.0.0 "$V1")"
mkdir -p .githooks.local; mv .githooks/pre-push .githooks.local/pre-push; rmdir .githooks
check "導入できる（独自のフックは .githooks.local/ に移せば衝突しない）" 0 "$(rc "$SYNC" init "$WORK/up-v1" "$UP" v1.0.0 "$V1")"
check "  sync のファイルを配置" "a v1" "$(cat methods/a.md)"
check "  実行権限を保つ" yes "$(if [ -x tool.sh ]; then echo yes; else echo no; fi)"
check "  seed のファイルを配置" "pj template" "$(cat docs/security/pj-sec/project.md)"
check "  取り込み先にない adapt のファイルを配置" "ci v1" "$(cat .github/workflows/security.yml)"
check "  既存の adapt のファイルは上書きしない" "target own rules" "$(cat AGENTS.md)"
check "  base-sec は配置しない" no "$(exists docs/security/base-sec/baseline.md)"
check "  manifest にないファイルは配置しない" "target" "$(cat README.md)"
check "  .githooks.local/ の独自のフックはそのまま" "target own hook" "$(cat .githooks.local/pre-push)"
check "  lock に版を記録" "v1.0.0" "$(sed -n 's/^version=//p' .ai-dso/lock)"
check "  lock にコミットを記録" "$V1" "$(sed -n 's/^commit=//p' .ai-dso/lock)"
check "導入済みなら init は失敗" 1 "$(rc "$SYNC" init "$WORK/up-v1" "$UP" v1.0.0 "$V1")"

echo "== B. base-sec の取り込み（apply-base-sec） =="
check "Claude Code からは拒否" 1 "$(rc env CLAUDECODE=1 "$SYNC" apply-base-sec "$WORK/up-v1")"
check "  拒否したときは配置しない" no "$(exists docs/security/base-sec/baseline.md)"
check "lock と違う版では失敗" 1 "$(rc nocc "$SYNC" apply-base-sec "$WORK/up-v2")"
check "人間が実行すれば取り込める" 0 "$(rc nocc "$SYNC" apply-base-sec "$WORK/up-v1")"
check "  base-sec を配置" "base v1" "$(cat docs/security/base-sec/baseline.md)"
git add -A && git commit -q -m adopt

echo "== C. 差分の検出（check） =="
check "一致していれば成功" 0 "$(rc "$SYNC" check "$WORK/up-v1")"
check "lock と違う版を渡すと失敗" 1 "$(rc "$SYNC" check "$WORK/up-v2")"
put methods/a.md "changed in target"
check "sync のファイルの改変を検出" 1 "$(rc "$SYNC" check "$WORK/up-v1")"
report="$("$SYNC" check "$WORK/up-v1" 2>/dev/null)"
grep -q '改変（sync）: methods/a.md' <<< "$report"; check "  改変したファイルを報告" 0 $?
git checkout -q -- methods/a.md
put docs/security/base-sec/baseline.md "weakened"
check "base-sec の改変を検出" 1 "$(rc "$SYNC" check "$WORK/up-v1")"
git checkout -q -- docs/security/base-sec/baseline.md
chmod -x tool.sh
check "実行権限の違いを検出" 1 "$(rc "$SYNC" check "$WORK/up-v1")"
chmod +x tool.sh
put methods/extra.md "extra"
check "sync のディレクトリの余分なファイルを検出" 1 "$(rc "$SYNC" check "$WORK/up-v1")"
rm methods/extra.md
rm .github/workflows/security.yml
check "adapt のファイルの配置漏れを検出" 1 "$(rc "$SYNC" check "$WORK/up-v1")"
git checkout -q -- .github/workflows/security.yml
put AGENTS.md "target adapted"
check "adapt のファイルの調整は改変としない" 0 "$(rc "$SYNC" check "$WORK/up-v1")"
git checkout -q -- AGENTS.md
check "新しい版に更新があれば 3" 3 "$(rc "$SYNC" check "$WORK/up-v1" "$WORK/up-v2")"
report="$("$SYNC" check "$WORK/up-v1" "$WORK/up-v2" 2>/dev/null)"
grep -q '変更（sync）: methods/a.md' <<< "$report"; check "  変更を報告" 0 $?
grep -q '追加（sync）: methods/c.md' <<< "$report"; check "  追加を報告" 0 $?
grep -q '削除（sync）: methods/b.md' <<< "$report"; check "  削除を報告" 0 $?
grep -q '変更（adapt）: AGENTS.md' <<< "$report"; check "  adapt の版の間の変更を報告" 0 $?
check "check はファイルを変更しない" "" "$(git status --porcelain)"

echo "== D. 取得（fetch） =="
check "版を取得できる" 0 "$(rc "$FETCH" v1.0.0 "$WORK/f1")"
check "  タグのコミットを取得" "$V1" "$(git -C "$WORK/f1" rev-parse HEAD)"
check "latest は最新の版" "version=v1.1.0" "$("$FETCH" latest "$WORK/f2" 2>/dev/null | head -n 1)"
check "リポジトリの中には取得しない" 64 "$(rc "$FETCH" v1.0.0 "$TG/inside")"
check "既存の出力先には取得しない" 64 "$(rc "$FETCH" v1.0.0 "$WORK/f1")"
check "ない版は失敗" 1 "$(rc "$FETCH" v9.9.9 "$WORK/f3")"
check "不正な版は失敗" 64 "$(rc "$FETCH" 'v1.0.0;id' "$WORK/f4")"
git -C "$UP" tag -f -a v1.0.0 -m moved "$V2" >/dev/null 2>&1
check "lock の版のタグが付け替えられていれば失敗" 1 "$(rc "$FETCH" v1.0.0 "$WORK/f5")"
check "  失敗したときは取得したファイルを残さない" no "$(exists "$WORK/f5")"
git -C "$UP" tag -f -a v1.0.0 -m v1.0.0 "$V1" >/dev/null 2>&1
cp .ai-dso/lock "$WORK/lock.bak"
put .ai-dso/lock "$(printf 'url=ext::sh -c id\nversion=v1.0.0\ncommit=%s' "$V1")"
check "lock の不正な URL は失敗" 1 "$(rc "$FETCH" v1.0.0 "$WORK/f6")"
cp "$WORK/lock.bak" .ai-dso/lock

echo "== E. 更新の取り込み（apply） =="
check "コミット SHA が違えば失敗" 1 "$(rc "$SYNC" apply "$WORK/up-v2" v1.1.0 "$V1")"
check "  失敗したときは変更しない" "" "$(git status --porcelain)"
check "取り込める" 0 "$(rc "$SYNC" apply "$WORK/up-v2" v1.1.0 "$V2")"
check "  変更を反映" "a v2" "$(cat methods/a.md)"
check "  追加を反映" "c v2" "$(cat methods/c.md)"
check "  ai-dso で削除されたファイルを削除" no "$(exists methods/b.md)"
check "  manifest から外れた sync のファイルを削除" no "$(exists tool.sh)"
check "  adapt のファイルは変更しない" "target own rules" "$(cat AGENTS.md)"
check "  seed のファイルは変更しない" "pj template" "$(cat docs/security/pj-sec/project.md)"
check "  base-sec は変更しない" "base v1" "$(cat docs/security/base-sec/baseline.md)"
check "  lock を更新" "v1.1.0" "$(sed -n 's/^version=//p' .ai-dso/lock)"
check "base-sec を取り込むまでは check が失敗" 1 "$(rc "$SYNC" check "$WORK/up-v2")"
check "base-sec を取り込める" 0 "$(rc nocc "$SYNC" apply-base-sec "$WORK/up-v2")"
check "  base-sec を更新" "base v2" "$(cat docs/security/base-sec/baseline.md)"
check "取り込み後は check が成功" 0 "$(rc "$SYNC" check "$WORK/up-v2")"

echo "== F. シンボリックリンク =="
put "$WORK/outside-secret" "secret"
cd "$UP" || exit 1
ln -s "$WORK/outside-secret" methods/link.md
git add -A && git commit -q -m v3 && git tag -a v1.2.0 -m v1.2.0
V3="$(git rev-parse HEAD)"
git clone -q --branch v1.2.0 "$UP" "$WORK/up-v3" 2>/dev/null
cd "$TG" || exit 1
git add -A && git commit -q -m v2
check "apply は失敗" 1 "$(rc "$SYNC" apply "$WORK/up-v3" v1.2.0 "$V3")"
check "  リンク先の内容をコピーしない" no "$(exists methods/link.md)"
check "  lock を更新しない" "v1.1.0" "$(sed -n 's/^version=//p' .ai-dso/lock)"
check "  何も変更しない" "" "$(git status --porcelain)"
check "check も失敗" 1 "$(rc "$SYNC" check "$WORK/up-v2" "$WORK/up-v3")"
TG2="$WORK/target2"
gitinit "$TG2"
cd "$TG2" || exit 1
check "init は失敗" 1 "$(rc "$SYNC" init "$WORK/up-v3" "$UP" v1.2.0 "$V3")"
check "  何も配置しない" no "$(exists methods/a.md)"
check "  lock を作らない" no "$(exists .ai-dso/lock)"

echo
echo "結果: OK=${pass} NG=${fail}"
[ "$fail" -eq 0 ]
