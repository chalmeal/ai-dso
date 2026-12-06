#!/usr/bin/env bash
# ai-dso: セキュリティレビュー結果を記録する
#
# 使い方:
#   scripts/security-review/record.sh pass  < report.md   # 合格として記録
#   scripts/security-review/record.sh fail  < report.md   # 不合格（記録を削除）
#
# レポート本文は標準入力から受け取り、.git/ai-dso/security-reviews/<tree>.md に保存する。
# 合格記録がある間だけ、同じステージ内容でのコミットが許可される。
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
# shellcheck source=lib.sh
. scripts/security-review/lib.sh

result="${1:-}"
case "$result" in
  pass|fail) ;;
  *) echo "usage: $0 pass|fail < report.md" >&2; exit 64 ;;
esac

if aidso_staged_diff --quiet; then
  echo "[ai-dso] ステージされた変更がありません。" >&2
  exit 1
fi

tree="$(aidso_staged_tree)"
file="$(aidso_review_file)"
report="$(cat)"

if [ -z "$report" ]; then
  echo "[ai-dso] レビューレポートが空です。標準入力でレポートを渡してください。" >&2
  exit 1
fi

if [ "$result" = "fail" ]; then
  rm -f "$file"
  echo "[ai-dso] 不合格: 指摘を修正して再ステージし、再度レビューしてください。" >&2
  exit 0
fi

{
  echo "<!-- ai-dso security review -->"
  echo "- result: pass"
  echo "- tree: ${tree}"
  echo "- reviewed_at: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "- files:"
  git diff --cached --name-only | sed 's/^/  - /'
  echo
  printf '%s\n' "$report"
} > "$file"

echo "[ai-dso] セキュリティレビュー合格を記録しました (tree: ${tree:0:12})"
