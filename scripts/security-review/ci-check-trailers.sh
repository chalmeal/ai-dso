#!/usr/bin/env bash
# ai-dso: CI 用。PR に含まれる各コミットが、コミット前セキュリティレビュー（git hooks）を経たかを確認する
#
# 使い方: scripts/security-review/ci-check-trailers.sh <base> <head>   # <base>..<head> のコミットを確認
#
# 判定（コミットごと）:
#   Security-Review トレーラーなし        … エラー（--no-verify、hooks 未設定の環境、GitHub 上での編集など）
#   Security-Review: skipped             … 警告（緊急時スキップ。事後レビューが必要）
#   値がコミットのツリーハッシュと異なる  … 警告（rebase・cherry-pick などでレビュー後に内容が変わった）
#   Dependabot のコミット                 … 警告（ローカルの hooks を通らないため、PR で人がレビューする）
# マージコミットと、内容の変更がないコミットは対象外。
# 出力は GitHub Actions のアノテーション形式（ローカルでもそのまま読める）。
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <base> <head>" >&2
  exit 64
fi
base="$1"
head="$2"

# アノテーションに埋め込む値のエスケープ（コミットメッセージは信頼できない入力として扱う）
esc() {
  local s="$1"
  s="${s//%/%25}"
  s="${s//$'\r'/%0D}"
  s="${s//$'\n'/%0A}"
  printf '%s' "$s"
}

empty_tree="$(git hash-object -t tree /dev/null)"
checked=0
errors=0
warnings=0

while IFS= read -r sha; do
  tree="$(git rev-parse "${sha}^{tree}")"
  parent_tree="$(git rev-parse --verify --quiet "${sha}^1^{tree}" || printf '%s' "$empty_tree")"
  [ "$tree" = "$parent_tree" ] && continue
  checked=$((checked + 1))

  label="$(esc "$(git log -1 --format='%h %s' "$sha")")"
  author="$(git log -1 --format='%ae' "$sha")"
  review="$(git log -1 --format='%(trailers:key=Security-Review,valueonly,separator=%x2C)' "$sha")"

  case "$author" in
    *'dependabot[bot]'*)
      echo "::warning title=Dependabot のコミット::${label} — ローカルの hooks を経ていません。PR で人がレビューしてください。"
      warnings=$((warnings + 1))
      continue
      ;;
  esac

  if [ -z "$review" ]; then
    echo "::error title=Security-Review なし::${label} — コミット前セキュリティレビューを経ていません（--no-verify、hooks 未設定、GitHub 上での編集など）。レビューしてコミットし直してください。"
    errors=$((errors + 1))
  elif [ "$review" = skipped ]; then
    echo "::warning title=レビューをスキップ::${label} — 緊急時スキップでコミットされています。事後レビューを実施してください。"
    warnings=$((warnings + 1))
  elif [ "$review" != "$tree" ]; then
    echo "::warning title=レビュー後に内容が変化::${label} — レビュー時の内容（$(esc "${review:0:12}")）とコミットの内容（${tree:0:12}）が異なります（rebase・cherry-pick など）。"
    warnings=$((warnings + 1))
  fi
done < <(git rev-list --no-merges --reverse "${base}..${head}")

echo "[ai-dso] コミット ${checked} 件を確認: エラー ${errors} 件 / 警告 ${warnings} 件"
[ "$errors" -eq 0 ]
