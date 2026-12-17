#!/usr/bin/env bash
# ai-dso: 開発環境のセットアップ（クローン後に1回実行）
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

git config core.hooksPath .githooks
chmod +x .githooks/* scripts/*.sh scripts/security-review/*.sh scripts/ai-dso-sync/*.sh .claude/hooks/*.sh
# 取り込み先の git hooks（ADR-034）。ないとき・シンボリックリンクのときは何もしない
if [ -d .githooks.local ] && [ ! -L .githooks.local ]; then
  find .githooks.local -maxdepth 1 -type f -exec chmod +x {} +
fi

echo "[ai-dso] git hooks を有効化しました (core.hooksPath=.githooks)"

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "[ai-dso] 推奨: gitleaks をインストールするとシークレット検出の精度が上がります（例: brew install gitleaks）"
fi
if ! command -v claude >/dev/null 2>&1; then
  echo "[ai-dso] 注意: claude コマンドが見つかりません。セキュリティレビューには Claude Code が必要です。"
fi

# 開発フローのラベル（Issue テンプレート・Dependabot が使う）が GitHub にあるかを確認する。
# ここでは GitHub 側を変更しない。足りなければ setup-labels.sh の実行を案内する。
labels_rc=0
scripts/setup-labels.sh --check >/dev/null 2>&1 || labels_rc=$?
case "$labels_rc" in
  0) ;;
  1) echo "[ai-dso] 開発フローのラベルが GitHub にありません。scripts/setup-labels.sh を実行して作成してください。" ;;
  *) echo "[ai-dso] 開発フローのラベルを確認できませんでした（gh・jq と gh へのログインが必要です）。リポジトリを作成した直後であれば scripts/setup-labels.sh を実行してください。" ;;
esac
