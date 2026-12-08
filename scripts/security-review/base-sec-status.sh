#!/usr/bin/env bash
# ai-dso: base-sec の変更が含まれるか、変更履歴に承認が記入済みかを表示する（読み取り専用）
#
# 使い方:
#   scripts/security-review/base-sec-status.sh                # コミット前: HEAD とステージを比較
#   scripts/security-review/base-sec-status.sh <base> <head>  # CI: PR の範囲（<base>..<head>）を比較
#
# 終了コード: 0 = 変更なし または 承認済み / 1 = 未承認 / 64 = 引数の誤り
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
# shellcheck source=lib.sh
. scripts/security-review/lib.sh

case "$#" in
  0) ;;
  2)
    AIDSO_CMP_BASE="$(git rev-parse --verify --quiet "$1^{commit}")" || { echo "[ai-dso] 不正なリビジョン: $1" >&2; exit 64; }
    AIDSO_CMP_HEAD="$(git rev-parse --verify --quiet "$2^{commit}")" || { echo "[ai-dso] 不正なリビジョン: $2" >&2; exit 64; }
    ;;
  *) echo "usage: $0 [<base> <head>]" >&2; exit 64 ;;
esac

if ! aidso_base_sec_changed; then
  echo "base-sec: 変更なし"
  exit 0
fi

echo "base-sec: 変更あり"
aidso_cmp_diff --name-status -- "$AIDSO_BASE_SEC_DIR" | sed 's/^/  /'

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
  exit 1
fi
