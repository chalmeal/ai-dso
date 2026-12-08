#!/usr/bin/env bash
# ai-dso: ステージ済みの変更に base-sec の変更が含まれるか、変更履歴に承認が記入済みかを表示する（読み取り専用）
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
# shellcheck source=lib.sh
. scripts/security-review/lib.sh

if ! aidso_base_sec_changed; then
  echo "base-sec: 変更なし"
  exit 0
fi

echo "base-sec: 変更あり"
git diff --cached --name-status --no-renames -- "$AIDSO_BASE_SEC_DIR" | sed 's/^/  /'

echo "変更履歴の記入状況（日付・変更者・承認者・変更内容をすべて記入した行の追加が必要）:"
while IFS= read -r path; do
  entries="$(aidso_base_sec_new_entries "$path")"
  if [ -n "$entries" ]; then
    printf '%s\n' "$entries" | while IFS=$'\t' read -r date author approver summary; do
      echo "  - ${path}: 記入済み（${date} / 変更者: ${author} / 承認者: ${approver} / ${summary}）"
    done
  else
    echo "  - ${path}: 未記入"
  fi
done < <(aidso_base_sec_required_docs)

if aidso_base_sec_approved; then
  echo "承認: 済"
else
  echo "承認: 未"
fi
