#!/usr/bin/env bash
# ai-dso: devcontainer の作成前にホスト側で実行する（devcontainer.json の initializeCommand）。
# 開発用 DB のパスワードをランダムに生成し、.devcontainer/.env に保存する。
# パスワードはコードに書かない（base-sec §3）。.env は .gitignore の対象で、コミットしない。
set -euo pipefail

env_file="$(cd "$(dirname "$0")" && pwd)/.env"

if [ -f "$env_file" ]; then
  exit 0
fi

# URL にそのまま入れられるよう、16進数の文字列にする
gen_password() {
  od -An -N24 -tx1 /dev/urandom | tr -d ' \n'
}

umask 077
{
  echo "# 開発用 DB のパスワード（initialize.sh が生成。コミットしない）"
  echo "POSTGRES_PASSWORD=$(gen_password)"
  echo "MIGRATOR_DB_PASSWORD=$(gen_password)"
  echo "APP_DB_PASSWORD=$(gen_password)"
} >"$env_file"

echo "[ai-dso] 開発用 DB のパスワードを生成しました（.devcontainer/.env）"
