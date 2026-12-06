#!/usr/bin/env bash
# ai-dso: Claude Code PreToolUse(Bash) hook
# Claude が git commit を実行しようとしたとき、ステージ内容がセキュリティレビュー済みでなければ拒否する。
# また、hook を回避する --no-verify / AIDSO_SKIP_SECURITY_REVIEW の使用を拒否する。
set -euo pipefail

input="$(cat)"
cmd="$(printf '%s' "$input" | jq -r '.tool_input.command // empty')"

# git commit を含むコマンドのみ対象（git -C <dir> commit なども含む）
if ! printf '%s' "$cmd" | grep -Eq '(^|[^[:alnum:]_./-])git([[:space:]]+-[[:alpha:]][^[:space:]]*([[:space:]]+[^-[:space:]][^[:space:]]*)?)*[[:space:]]+commit([[:space:]]|$)'; then
  exit 0
fi

deny() {
  jq -n --arg reason "$1" '{
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: $reason
    }
  }'
  exit 0
}

# フラグ判定はクォート内（コミットメッセージ等）を除いて行う
flags="$(printf '%s' "$cmd" | sed -E "s/\"[^\"]*\"//g; s/'[^']*'//g")"

if printf '%s' "$flags" | grep -Eq -- '--no-verify|(^|[[:space:]])-[[:alpha:]]*n[[:alpha:]]*([[:space:]]|$)|AIDSO_SKIP_SECURITY_REVIEW'; then
  deny "[ai-dso] git hooks を回避するコミット（--no-verify / -n / AIDSO_SKIP_SECURITY_REVIEW）は禁止されています。スキップが必要な場合は人間が判断して実行してください。"
fi

cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}"
# shellcheck source=../../scripts/security-review/lib.sh
. scripts/security-review/lib.sh

if printf '%s' "$flags" | grep -Eq -- '(^|[[:space:]])(-[[:alpha:]]*a[[:alpha:]]*|--all)([[:space:]]|$)'; then
  deny "[ai-dso] git commit -a は使わず、git add で対象を明示的にステージしてから /pre-commit-security-review を実行し、その後コミットしてください。"
fi

if ! aidso_is_reviewed; then
  deny "[ai-dso] ステージされた内容はセキュリティレビューが未実施です。/pre-commit-security-review スキルでレビューを実施し、合格を記録してからコミットしてください（レビュー後にステージ内容を変えた場合は再レビューが必要です）。"
fi

exit 0
