# ai-dso: 開発用コンテナ（Node.js 24 + リポジトリのスクリプトが使うツール）
# ベースイメージはダイジェストで固定する（base-sec §4）。更新するときはタグとダイジェストを揃えて書き換える。
FROM mcr.microsoft.com/devcontainers/typescript-node:24-trixie@sha256:d757292f5050d7b10bae4e0df80da615db98a68b6fdc412558caf24087452fd6

# セキュリティレビュー・ラベル設定・ShellCheck で使うツール
RUN apt-get update \
  && apt-get install -y --no-install-recommends jq gh shellcheck \
  && rm -rf /var/lib/apt/lists/*

# gitleaks（コミット前のシークレット検出）。セキュリティ CI と同じバージョンを、チェックサムを検証して入れる。
ARG GITLEAKS_VERSION=8.30.1
ARG GITLEAKS_SHA256_X64=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
ARG GITLEAKS_SHA256_ARM64=e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080
ARG TARGETARCH
RUN set -eu; \
  case "${TARGETARCH}" in \
    amd64) arch=x64; sha="${GITLEAKS_SHA256_X64}" ;; \
    arm64) arch=arm64; sha="${GITLEAKS_SHA256_ARM64}" ;; \
    *) echo "unsupported architecture: ${TARGETARCH}" >&2; exit 1 ;; \
  esac; \
  curl -fsSL -o /tmp/gitleaks.tar.gz \
    "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_${arch}.tar.gz"; \
  echo "${sha}  /tmp/gitleaks.tar.gz" | sha256sum -c -; \
  tar xzf /tmp/gitleaks.tar.gz -C /usr/local/bin gitleaks; \
  rm /tmp/gitleaks.tar.gz

# pnpm は apps/package.json の packageManager で固定したバージョンを corepack が取得する
RUN corepack enable
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0

# Claude Code の設定・ログイン情報を置くディレクトリ（compose.yaml で名前付きボリュームをマウントする）。
# 新しいボリュームはこのディレクトリの所有者（node）を引き継ぐ。
RUN install -d -o node -g node /home/node/.claude

USER node
