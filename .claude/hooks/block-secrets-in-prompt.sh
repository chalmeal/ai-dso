#!/usr/bin/env bash
# ai-dso: Claude Code UserPromptSubmit hook
# 開発者が入力したプロンプトに、認証情報（APIキー・トークン・秘密鍵）と思われる文字列が含まれる場合、
# AI に送信する前に止めて警告する。止めたプロンプトは送信されず、会話にも残らない。
#
# 終了コード 2 で送信を止め、標準エラー出力の内容をユーザーに表示する。
# 検査できない場合（入力の解析に失敗した等）も送信を止める（フェイルクローズ）。
# 検出した値そのものは表示しない（画面やログへの二次漏えい防止）。
set -uo pipefail

block() {
  printf '%s\n' "$1" >&2
  exit 2
}

cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" 2>/dev/null \
  || block "[ai-dso] プロジェクトのディレクトリに移動できず、プロンプトを検査できなかったため送信を止めました。"
# shellcheck source=../../scripts/security-review/lib.sh
if ! . scripts/security-review/lib.sh 2>/dev/null || [ -z "${AIDSO_SECRET_PATTERNS:-}" ]; then
  block "[ai-dso] 検出パターンを読み込めず、プロンプトを検査できなかったため送信を止めました。"
fi

prompt="$(jq -er '.prompt' 2>/dev/null)" \
  || block "[ai-dso] プロンプトを検査できなかったため送信を止めました（jq がインストールされているか確認してください）。"

# here-string で渡す（パイプ + grep -q は pipefail 下で一致を取りこぼすことがあるため）
if grep -Eq -- "$AIDSO_SECRET_PATTERNS" <<< "$prompt"; then
  block "[ai-dso] 認証情報（APIキー・トークン・秘密鍵など）と思われる文字列が含まれているため、送信を止めました。このプロンプトは AI に送られていません。
値を伏せる（例: sk-ant-xxxx...、AKIA****）か、ダミーの値に置き換えて送り直してください。
本物の認証情報を他の場所（チャット、Issue、コミット等）にも貼っていた場合は、ai-dso/methods/security/incident/secret-leak.md に従って対応してください。"
fi
exit 0
