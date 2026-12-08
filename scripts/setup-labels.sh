#!/usr/bin/env bash
# ai-dso: .github/labels.json に定義したラベルを、GitHub のリポジトリに作成・更新する
#
# 使い方: scripts/setup-labels.sh [--check]
#   引数なし  定義どおりにラベルを作成する。同じ名前のラベルがあれば、色と説明を定義に合わせて更新する
#   --check   ラベルが揃っているかだけを確認する（GitHub 側は変更しない）
#
# テンプレート・クローンから新しいリポジトリを作成したら、1回実行する（GitHub はラベルを引き継がないため）。
# 定義にないラベル（GitHub が最初から作るラベルなど）は削除しない。
# 必要なもの: gh（ログイン済みで、対象リポジトリのラベルを変更できる権限）、jq
#
# 終了コード: 0 成功（--check ではラベルが揃っている）、1 ラベルが足りない（--check のみ）、
#             64 引数の誤り、65 定義ファイルの誤り、69 gh・jq がない、または gh にログインしていない
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

labels_file=".github/labels.json"
mode="apply"
case "${1:-}" in
  "") ;;
  --check) mode="check" ;;
  *)
    echo "使い方: scripts/setup-labels.sh [--check]" >&2
    exit 64
    ;;
esac

for cmd in gh jq; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[ai-dso] ${cmd} が見つかりません。インストールしてから実行してください。" >&2
    exit 69
  fi
done
if ! gh auth status >/dev/null 2>&1; then
  echo "[ai-dso] gh にログインしていません。gh auth login を実行してください。" >&2
  exit 69
fi

# 名前は空でない文字列（gh のオプションと誤認されないよう「-」で始まらない）、色は16進6桁、説明は文字列であること
if ! jq -e 'type == "array" and length > 0 and all(.[];
      (.name | type == "string" and length > 0 and (startswith("-") | not) and (test("[\\t\\n]") | not))
      and (.color | type == "string" and test("^[0-9a-fA-F]{6}$"))
      and (.description | type == "string" and (test("[\\t\\n]") | not)))' "$labels_file" >/dev/null 2>&1; then
  echo "[ai-dso] ${labels_file} の形式が正しくありません（name・color（16進6桁）・description の配列）。" >&2
  exit 65
fi

repo="$(gh repo view --json nameWithOwner -q .nameWithOwner)"

if [ "$mode" = "check" ]; then
  existing="$(gh label list --repo "$repo" --limit 1000 --json name -q '.[].name')"
  missing=()
  while IFS= read -r name; do
    grep -Fxq -- "$name" <<< "$existing" || missing+=("$name")
  done < <(jq -r '.[].name' "$labels_file")

  if [ "${#missing[@]}" -gt 0 ]; then
    echo "[ai-dso] ${repo} に次のラベルがありません: ${missing[*]}"
    exit 1
  fi
  echo "[ai-dso] ${repo} のラベルは揃っています。"
  exit 0
fi

echo "[ai-dso] ${repo} にラベルを作成・更新します（定義: ${labels_file}）"
while IFS=$'\t' read -r name color description; do
  gh label create "$name" --repo="$repo" --color="$color" --description="$description" --force >/dev/null
  echo "  ${name}"
done < <(jq -r '.[] | [.name, .color, .description] | @tsv' "$labels_file")
echo "[ai-dso] 完了しました。"
