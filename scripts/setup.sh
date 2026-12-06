#!/usr/bin/env bash
# ai-dso: 開発環境のセットアップ（クローン後に1回実行）
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

git config core.hooksPath .githooks
chmod +x .githooks/* scripts/*.sh scripts/security-review/*.sh .claude/hooks/*.sh

echo "[ai-dso] git hooks を有効化しました (core.hooksPath=.githooks)"

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "[ai-dso] 推奨: gitleaks をインストールするとシークレット検出の精度が上がります（例: brew install gitleaks）"
fi
if ! command -v claude >/dev/null 2>&1; then
  echo "[ai-dso] 注意: claude コマンドが見つかりません。セキュリティレビューには Claude Code が必要です。"
fi
