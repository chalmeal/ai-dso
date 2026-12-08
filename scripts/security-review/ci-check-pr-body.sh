#!/usr/bin/env bash
# ai-dso: CI 用。PR 本文に、PR の各コミットのセキュリティレビュー結果が記載されているかを確認する
#
# 使い方: scripts/security-review/ci-check-pr-body.sh <base> <head> < PR本文
#
# 判定:
#   本文に「## セキュリティレビュー」節がない                         … エラー
#   Security-Review トレーラーのハッシュ（先頭12桁）が節の中にない     … エラー（コミットごと）
# トレーラーがない・skipped のコミット、Dependabot のコミットは #2（ci-check-trailers.sh）で扱うため対象外。
# マージコミットと、内容の変更がないコミットも対象外。
# PR 本文は信頼できない入力として扱い、出力に含めない。
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <base> <head> < pr-body.md" >&2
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

# GitHub の PR 本文は改行が CRLF のことがある
body="$(tr -d '\r')"
# 「## セキュリティレビュー」から次の「## 」見出しの手前までを節として取り出す
section="$(awk '/^## / { in_sec = ($0 ~ /^## セキュリティレビュー[[:space:]]*$/) ; if (in_sec) found = 1; next } in_sec { print } END { if (!found) exit 1 }' <<< "$body")" || {
  echo "::error title=セキュリティレビューの記載なし::PR 本文に「## セキュリティレビュー」節がありません。scripts/security-review/pr-summary.sh の出力を本文に記載してください。"
  exit 1
}

empty_tree="$(git hash-object -t tree /dev/null)"
checked=0
errors=0

while IFS= read -r sha; do
  tree="$(git rev-parse "${sha}^{tree}")"
  parent_tree="$(git rev-parse --verify --quiet "${sha}^1^{tree}" || printf '%s' "$empty_tree")"
  [ "$tree" = "$parent_tree" ] && continue
  case "$(git log -1 --format='%ae' "$sha")" in
    *'dependabot[bot]'*) continue ;;
  esac
  review="$(git log -1 --format='%(trailers:key=Security-Review,valueonly,separator=%x2C)' "$sha")"
  case "$review" in
    ''|skipped) continue ;;
  esac
  checked=$((checked + 1))

  if ! grep -qF -- "${review:0:12}" <<< "$section"; then
    echo "::error title=レビュー結果の記載漏れ::$(esc "$(git log -1 --format='%h %s' "$sha")") — このコミットのレビュー結果（$(esc "${review:0:12}")）が PR 本文の「セキュリティレビュー」節にありません。pr-summary.sh で生成し直して本文を更新してください。"
    errors=$((errors + 1))
  fi
done < <(git rev-list --no-merges --reverse "${base}..${head}")

echo "[ai-dso] コミット ${checked} 件のレビュー記載を確認: エラー ${errors} 件"
[ "$errors" -eq 0 ]
