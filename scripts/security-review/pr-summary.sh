#!/usr/bin/env bash
# ai-dso: PR 本文に記載する「セキュリティレビュー」節を、各コミットのレビュー記録から生成する
#
# 使い方: scripts/security-review/pr-summary.sh [<base> [<head>]]
#   既定はリモートの既定ブランチ（origin/HEAD）と HEAD。origin/HEAD がない場合は <base> を指定する
#   （または git remote set-head origin --auto で設定する）。<base> と <head> のマージベースから <head> までのコミットを対象にする。
#   出力（Markdown）を PR 本文に貼り付ける。PR にコミットを追加したら、生成し直して本文を更新する。
#
# レビュー記録（.git/ai-dso/security-reviews/<tree>.md）はローカルにしかないため、レビューした環境で実行する。
# 記録の見出しは、PR 本文の節（##）と衝突しないよう2段下げて出力する。
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

if [ -n "${1:-}" ]; then
  base_ref="$1"
elif git rev-parse --verify --quiet refs/remotes/origin/HEAD >/dev/null; then
  base_ref=origin/HEAD
else
  echo "[ai-dso] リモートの既定ブランチ（origin/HEAD）が分かりません。比較の起点を引数で指定するか、git remote set-head origin --auto を実行してください。" >&2
  exit 64
fi
head_ref="${2:-HEAD}"
for ref in "$base_ref" "$head_ref"; do
  if ! git rev-parse --verify --quiet "${ref}^{commit}" >/dev/null; then
    echo "[ai-dso] コミットを特定できません: ${ref}" >&2
    exit 64
  fi
done
base="$(git merge-base "$base_ref" "$head_ref")"
dir="$(git rev-parse --git-path ai-dso/security-reviews)"
empty_tree="$(git hash-object -t tree /dev/null)"

echo "## セキュリティレビュー"
echo
echo "<!-- scripts/security-review/pr-summary.sh で生成。コミットを追加したら生成し直して更新する -->"

count=0
while IFS= read -r sha; do
  tree="$(git rev-parse "${sha}^{tree}")"
  parent_tree="$(git rev-parse --verify --quiet "${sha}^1^{tree}" || printf '%s' "$empty_tree")"
  [ "$tree" = "$parent_tree" ] && continue
  count=$((count + 1))

  review="$(git log -1 --format='%(trailers:key=Security-Review,valueonly,separator=%x2C)' "$sha")"
  echo
  echo "### $(git log -1 --format='%h %s' "$sha")"
  echo
  if [ -z "$review" ]; then
    echo "- Security-Review: なし（コミット前セキュリティレビューを経ていません）"
    continue
  fi
  if [ "$review" = skipped ]; then
    echo "- Security-Review: skipped（緊急時スキップ。事後レビューが必要です）"
    continue
  fi
  echo "- Security-Review: \`${review:0:12}\`"
  record="${dir}/${review}.md"
  if [ ! -f "$record" ]; then
    echo "- レビュー記録: この環境にありません（別の環境でレビューされたコミット）"
    continue
  fi
  result="$(sed -n '/^- result: /{s///p;q;}' "$record")"
  reviewed_at="$(sed -n '/^- reviewed_at: /{s///p;q;}' "$record")"
  case "$result" in
    pass) result="合格" ;;
    *) result="${result:-不明}" ;;
  esac
  echo "- 判定: ${result}（${reviewed_at:-日時不明}）"
  echo
  echo "<details><summary>レビュー記録</summary>"
  echo
  # 記録の先頭のメタデータ（コメント・result・tree・reviewed_at・files）を除き、レポート本文だけを出す
  awk 'body { print; next } /^$/ { body = 1 }' "$record" | sed -E 's/^(#{1,4}) /\1## /'
  echo
  echo "</details>"
done < <(git rev-list --no-merges --reverse "${base}..${head_ref}")

if [ "$count" -eq 0 ]; then
  echo
  echo "- 対象のコミットはありません。"
fi
