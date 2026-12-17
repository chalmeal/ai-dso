#!/usr/bin/env bash
# ai-dso: 取り込み先で、ai-dso の指定した版をリポジトリの外のディレクトリに取得する
#
# 使い方（取り込み先のリポジトリの中で実行する）:
#   fetch.sh <版|latest> <出力先>
#     取得元は .ai-dso/lock の url。<版> は vMAJOR.MINOR.PATCH、latest は最新のタグ。
#     <出力先> はまだないディレクトリで、取り込み先のリポジトリの外（例: mktemp -d の配下）に限る。
#     .ai-dso/lock の版を取得したときは、記録したコミット SHA と一致するかを確かめ、違えば失敗する（タグの付け替えの検出）。
#   成功すると、標準出力に version=<版> と commit=<コミット SHA> を出力する。
#
# 取得したファイルは実行しない（sync.sh が比較・コピーするだけ）。
# 詳細: ai-dso/methods/develop/adoption.md
set -euo pipefail
export LC_ALL=C

LOCK=.ai-dso/lock

die() { # <終了コード> <メッセージ>
  echo "[ai-dso] $2" >&2
  exit "$1"
}

[ $# -eq 2 ] || die 64 "使い方: fetch.sh <版|latest> <出力先>"
want="$1"
out="$2"

ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || die 1 "git のリポジトリ（取り込み先）の中で実行してください。"
cd "$ROOT"
[ -f "$LOCK" ] || die 1 "$LOCK がありません。ai-dso を導入したリポジトリで実行してください。"
url="$(sed -n 's/^url=//p' "$LOCK" | head -n 1)"
lock_version="$(sed -n 's/^version=//p' "$LOCK" | head -n 1)"
lock_commit="$(sed -n 's/^commit=//p' "$LOCK" | head -n 1)"
# https・ssh・ローカルの絶対パスだけを許可する（ext:: などの任意コマンドを実行しうる形式を拒否）
[[ "$url" =~ ^(https://|ssh://|git@[A-Za-z0-9.-]+:|/)[A-Za-z0-9._~:/@%+-]+$ ]] \
  || die 1 "$LOCK の url が不正です（https://・ssh://・git@<ホスト>:・絶対パスのみ）。"
[[ "$lock_commit" =~ ^[0-9a-f]{40}$ ]] || die 1 "$LOCK の commit が不正です。"

# 出力先: まだなく、親ディレクトリがあり、取り込み先のリポジトリの外であること
[ ! -e "$out" ] || die 64 "出力先がすでにあります: $out"
parent="$(cd "$(dirname "$out")" 2>/dev/null && pwd -P)" || die 64 "出力先の親ディレクトリがありません: $out"
case "$parent/" in
  "$ROOT"/*) die 64 "出力先は取り込み先のリポジトリの外にしてください: $out" ;;
esac
dest="$parent/$(basename "$out")"

if [ "$want" = latest ]; then
  tags="$(git ls-remote --tags --refs -- "$url" 'refs/tags/v*')" \
    || die 1 "ai-dso のタグを取得できませんでした（取得元: $url）。"
  version="$(printf '%s\n' "$tags" | sed -n 's#^[0-9a-f]*[[:space:]]refs/tags/##p' \
    | { grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' || true; } | sort -t. -k1.2,1n -k2,2n -k3,3n | tail -n 1)"
  [ -n "$version" ] || die 1 "ai-dso に版のタグ（vMAJOR.MINOR.PATCH）がありません（取得元: $url）。"
else
  version="$want"
  [[ "$version" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || die 64 "版の形式が不正です（vMAJOR.MINOR.PATCH または latest）: $version"
  [ -n "$(git ls-remote --tags --refs -- "$url" "refs/tags/$version")" ] \
    || die 1 "ai-dso に版のタグ $version がないか、取得元にアクセスできません（取得元: $url）。"
fi

git -c advice.detachedHead=false clone -q --depth 1 --branch "$version" -- "$url" "$dest" \
  || die 1 "ai-dso の $version を取得できませんでした（取得元: $url）。"
commit="$(git -C "$dest" rev-parse HEAD)"
# 同じ名前のブランチではなく、タグを取得したことを確かめる
if [ "$(git -C "$dest" rev-parse --verify --quiet "refs/tags/${version}^{commit}")" != "$commit" ]; then
  rm -rf "$dest"
  die 1 "取得したコミットが、タグ $version の指すコミットと一致しません（取得元: $url）。"
fi

if [ "$version" = "$lock_version" ] && [ "$commit" != "$lock_commit" ]; then
  rm -rf "$dest"
  die 1 "ai-dso の $version が指すコミット（${commit}）が、$LOCK に記録したコミット（${lock_commit}）と違います。タグが付け替えられた可能性があります。取り込みを止め、ai-dso の管理者に確認してください。"
fi

echo "version=$version"
echo "commit=$commit"
