#!/usr/bin/env bash
# ai-dso: Claude Code PreToolUse(Bash / Write / Edit) hook
# Claude が git commit を実行しようとしたとき、ステージ内容がセキュリティレビュー済みでなければ拒否する。
# base-sec（全プロジェクト共通のセキュリティ基準）の変更に、変更履歴での承認の記入がなければ拒否する。
# また、hook を回避する --no-verify / AIDSO_SKIP_SECURITY_REVIEW の使用、
# AI によるレビュー記録の作成、base-sec の変更履歴（変更者・承認者）への記入・改変を拒否する。
set -euo pipefail

input="$(cat)"
cmd="$(printf '%s' "$input" | jq -r '.tool_input.command // empty')"
file_path="$(printf '%s' "$input" | jq -r '.tool_input.file_path // .tool_input.notebook_path // empty')"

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

# レビュー記録（.git/ai-dso/）を AI が直接書き換えることを拒否する
case "$file_path" in
  */.git/ai-dso/*|.git/ai-dso/*)
    deny "[ai-dso] .git/ai-dso/ 配下（セキュリティレビュー記録）を直接編集することは禁止されています。"
    ;;
esac

cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}"
# shellcheck source=../../scripts/security-review/lib.sh
. scripts/security-review/lib.sh

# base-sec の変更履歴の変更者・承認者は人間（変更者）が記入する。
# 編集後の内容を求め、記入済みの行が追加・変更・削除される場合は拒否する（変更者・承認者が空欄の行の追加は可）。
case "$file_path" in
  */"$AIDSO_BASE_SEC_DIR"/*|"$AIDSO_BASE_SEC_DIR"/*)
    current="$file_path"
    [ -f "$current" ] || current=/dev/null
    after="$(printf '%s' "$input" | jq -r --rawfile cur "$current" '
      def rep1($s; $o; $n): ($s | split($o)) as $p
        | if ($p | length) < 2 then $s else $p[0] + $n + ($p[1:] | join($o)) end;
      def apply($s; $e): if ($e.replace_all // false)
        then ($s | split($e.old_string) | join($e.new_string))
        else rep1($s; $e.old_string; $e.new_string) end;
      if .tool_name == "Write" then .tool_input.content
      elif .tool_name == "Edit" then apply($cur; .tool_input)
      elif .tool_name == "MultiEdit" then reduce .tool_input.edits[] as $e ($cur; apply(.; $e))
      else $cur end')"
    if [ "$(aidso_filled_history_rows < "$current")" != "$(printf '%s\n' "$after" | aidso_filled_history_rows)" ]; then
      deny "[ai-dso] base-sec の変更履歴の「変更者」「承認者」は、変更者本人が直接記入します。AI エージェントは記入・変更・削除できません（変更者・承認者を空欄にした行の追加は可能です）。ユーザーに記入を依頼してください。"
    fi
    ;;
esac

# git commit を含むコマンドのみ対象（git -C <dir> commit なども含む）
# grep -q にはパイプでなくヒアストリングで渡す（pipefail 下で前段が SIGPIPE になり「不一致」と誤判定されるのを防ぐ）
if ! grep -Eq '(^|[^[:alnum:]_./-])git([[:space:]]+-[[:alpha:]][^[:space:]]*([[:space:]]+[^-[:space:]][^[:space:]]*)?)*[[:space:]]+commit([[:space:]]|$)' <<< "$cmd"; then
  exit 0
fi

# フラグ判定はクォート内（コミットメッセージ等）を除いて行う
flags="$(printf '%s' "$cmd" | sed -E "s/\"[^\"]*\"//g; s/'[^']*'//g")"

if grep -Eq -- '--no-verify|(^|[[:space:]])-[[:alpha:]]*n[[:alpha:]]*([[:space:]]|$)|AIDSO_SKIP_SECURITY_REVIEW' <<< "$flags"; then
  deny "[ai-dso] git hooks を回避するコミット（--no-verify / -n / AIDSO_SKIP_SECURITY_REVIEW）は禁止されています。スキップが必要な場合は人間が判断して実行してください。"
fi

if grep -Eq -- '(^|[[:space:]])(-[[:alpha:]]*a[[:alpha:]]*|--all)([[:space:]]|$)' <<< "$flags"; then
  deny "[ai-dso] git commit -a は使わず、git add で対象を明示的にステージしてから /pre-commit-security-review を実行し、その後コミットしてください。"
fi

if ! aidso_is_reviewed; then
  deny "[ai-dso] ステージされた内容はセキュリティレビューが未実施です。/pre-commit-security-review スキルでレビューを実施し、合格を記録してからコミットしてください（レビュー後にステージ内容を変えた場合は再レビューが必要です）。"
fi

if aidso_base_sec_changed && ! aidso_base_sec_approved; then
  deny "[ai-dso] ${AIDSO_BASE_SEC_DIR}/（全プロジェクト共通のセキュリティ基準）の変更に承認の記入がありません。ユーザーにプロジェクト責任者の承認の有無を確認し、承認済みであれば、変更したドキュメント最下部の「変更履歴」に今回の変更の行（日付・変更者・承認者・変更内容）をユーザー自身に記入・再ステージしてもらってください（AI エージェントは変更者・承認者を記入できません）。記入状況は scripts/security-review/base-sec-status.sh で確認できます。"
fi

exit 0
