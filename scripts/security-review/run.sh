#!/usr/bin/env bash
# ai-dso: ステージ済みの変更に対して Claude Code でセキュリティレビューを実行する
#
# ターミナルから手動でコミットする人向けのラッパー。
# 内部で Claude Code の /pre-commit-security-review スキルを非対話モードで実行し、
# 合格した場合のみレビュー記録が作成される。
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

if git diff --cached --quiet; then
  echo "[ai-dso] ステージされた変更がありません。git add してから実行してください。" >&2
  exit 1
fi

if ! command -v claude >/dev/null 2>&1; then
  echo "[ai-dso] claude コマンドが見つかりません。Claude Code をインストールしてください。" >&2
  exit 1
fi

claude -p "/pre-commit-security-review" \
  --allowedTools "Read,Grep,Glob,Bash(git diff:*),Bash(git status:*),Bash(git log:*),Bash(git show:*),Bash(scripts/security-review/record.sh:*)"

# shellcheck source=lib.sh
. scripts/security-review/lib.sh
if aidso_is_reviewed; then
  echo "[ai-dso] レビュー合格。git commit できます。"
else
  echo "[ai-dso] レビュー未合格です。指摘を修正して再ステージし、再実行してください。" >&2
  exit 1
fi
