#!/usr/bin/env bash
# ai-dso: PostgreSQL の初回作成時に実行する（/docker-entrypoint-initdb.d）。
# パスワードを環境変数から psql の変数として渡し、init.sql を実行する。
set -euo pipefail

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --set=migrator_password="$MIGRATOR_DB_PASSWORD" \
  --set=app_password="$APP_DB_PASSWORD" \
  --file /opt/ai-dso/init.sql
