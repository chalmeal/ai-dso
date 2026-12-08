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

# shellcheck source=lib.sh
. scripts/security-review/lib.sh

# 非対話モードではユーザーに承認を確認できないため、base-sec の変更履歴は事前に記入しておく
if aidso_base_sec_changed && ! aidso_base_sec_approved; then
  cat >&2 <<EOF
[ai-dso] ${AIDSO_BASE_SEC_DIR}/（全プロジェクト共通のセキュリティ基準）の変更に承認の記入がありません。
  プロジェクト責任者の承認を得たうえで、変更したドキュメントの「変更履歴」に今回の変更の行
  （日付・変更者・承認者・変更内容）を記入して再ステージし、再度レビューしてください。

EOF
  scripts/security-review/base-sec-status.sh >&2 || true
  exit 1
fi

claude -p "/pre-commit-security-review" \
  --allowedTools "Read,Grep,Glob,Bash(git diff:*),Bash(git status:*),Bash(git log:*),Bash(git show:*),Bash(scripts/security-review/base-sec-status.sh),Bash(scripts/security-review/record.sh:*)"

if aidso_is_reviewed; then
  echo "[ai-dso] レビュー合格。git commit できます。"
else
  echo "[ai-dso] レビュー未合格です。指摘を修正して再ステージし、再実行してください。" >&2
  exit 1
fi
