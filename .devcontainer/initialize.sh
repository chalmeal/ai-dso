#!/usr/bin/env bash
# ai-dso: devcontainer の作成前にホスト側で実行する（devcontainer.json の initializeCommand）。
# 開発用 DB のパスワードと backend の AUTH_SECRET をランダムに生成し、.devcontainer/.env に保存する。
# パスワードはコードに書かない（base-sec §3）。.env は .gitignore の対象で、コミットしない。
set -euo pipefail

env_file="$(cd "$(dirname "$0")" && pwd)/.env"

# URL にそのまま入れられるよう、16進数の文字列にする
gen_password() {
  od -An -N24 -tx1 /dev/urandom | tr -d ' \n'
}

# 確認コードの HMAC の鍵（32 バイト）
gen_secret() {
  od -An -N32 -tx1 /dev/urandom | tr -d ' \n'
}

if [ -f "$env_file" ]; then
  # 前のバージョンで作った .env には AUTH_SECRET がないため、足りなければ追加する
  if ! grep -q '^AUTH_SECRET=' "$env_file"; then
    echo "AUTH_SECRET=$(gen_secret)" >>"$env_file"
    echo "[ai-dso] AUTH_SECRET を生成しました（.devcontainer/.env）"
  fi
  exit 0
fi

umask 077
{
  echo "# 開発用 DB のパスワードと AUTH_SECRET（initialize.sh が生成。コミットしない）"
  echo "POSTGRES_PASSWORD=$(gen_password)"
  echo "MIGRATOR_DB_PASSWORD=$(gen_password)"
  echo "APP_DB_PASSWORD=$(gen_password)"
  echo "AUTH_SECRET=$(gen_secret)"
} >"$env_file"

echo "[ai-dso] 開発用 DB のパスワードと AUTH_SECRET を生成しました（.devcontainer/.env）"
