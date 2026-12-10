# アプリケーション構成

`apps/` のアプリケーションの構成と、使う技術・DB の製品とバージョン、開発環境をまとめます。
AWS などのインフラ面の構成は、infra を作るときに `overview.md` などに書きます（[記載ルール](conventions.md)）。

## 概要

ブラウザは web（Next.js）だけにアクセスし、web がサーバー側から backend（Hono）を呼びます。
DB（PostgreSQL）に接続するのは backend だけです（[ADR-010](../../plan/20261208_feat-apps-template/002-apps-template.md#adr-010-テンプレートのアプリケーションを-backendhonoと-webnextjsの2つにする)）。

## 構成図

```mermaid
flowchart LR
    user[利用者のブラウザ]
    subgraph app[アプリケーション]
        web[web<br/>Next.js]
        backend[backend<br/>Hono]
    end
    subgraph data[データ]
        db[(PostgreSQL)]
    end
    user -->|HTTPS| web
    web -->|サーバー側から HTTP| backend
    backend -->|Prisma| db
```

- backend の URL（`BACKEND_URL`）はブラウザに渡さない。
- backend の CORS は許可リスト方式で、既定では許可しない（ブラウザから直接呼ばない）。

## 構成要素

| 構成要素 | 技術 | 用途 | ソース | 備考 |
| --- | --- | --- | --- | --- |
| web | Next.js（App Router） | 画面の表示、backend の呼び出し | [apps/web/](../../../apps/web/README.md) | `output: "standalone"` でビルドする |
| backend | Hono（`@hono/node-server`） | API、業務ロジック、DB へのアクセス | [apps/backend/](../../../apps/backend/README.md) | API の設計書は [api/](../api/README.md) |
| DB | PostgreSQL | データの保存 | [apps/backend/prisma/](../../../apps/backend/prisma/schema.prisma) | テーブルの設計書は [db/](../db/README.md) |

## 技術とバージョン

| 項目 | 内容 | 決定 |
| --- | --- | --- |
| ランタイム | Node.js 24 LTS | [ADR-011](../../plan/20261208_feat-apps-template/002-apps-template.md#adr-011-パッケージ管理に-pnpm-を使いapps-をワークスペースのルートにするnodejs-は-24-lts-とする) |
| パッケージ管理 | pnpm（`apps/` がワークスペースのルート） | ADR-011 |
| 言語 | TypeScript（strict） | — |
| DB | PostgreSQL 18 | [ADR-016](../../plan/20261208_feat-apps-template/002-apps-template.md#adr-016-db-に-postgresqlorm-に-prisma-を使う) |
| ORM | Prisma（ドライバーアダプター `@prisma/adapter-pg`） | ADR-016 |
| テスト | Vitest | [ADR-012](../../plan/20261208_feat-apps-template/002-apps-template.md#adr-012-テストに-vitestlint整形に-eslint-と-prettier-を使う) |
| lint・整形 | ESLint、Prettier | ADR-012 |

ライブラリの正確なバージョンは、各アプリの `package.json` と `apps/pnpm-lock.yaml` を正とします。

## DB のユーザーと権限

アプリ用とマイグレーション用で DB ユーザーを分けます（[ADR-017](../../plan/20261208_feat-apps-template/002-apps-template.md#adr-017-アプリ用とマイグレーション用で-db-ユーザーを分ける)）。

| ユーザー | 用途 | 権限 | 接続先の設定 |
| --- | --- | --- | --- |
| `app` | アプリ（backend）の実行 | テーブルのデータの読み書き（SELECT・INSERT・UPDATE・DELETE）、シーケンスの利用 | `DATABASE_URL` |
| `migrator` | マイグレーション | `public` スキーマの所有者（テーブルの作成・変更・削除）。開発環境では、Prisma のシャドウ DB を作るため CREATEDB も持つ | `MIGRATION_DATABASE_URL` |

- `migrator` が作ったテーブル・シーケンスには、`ALTER DEFAULT PRIVILEGES` で `app` の権限が自動で付く。
- 生の SQL は、パラメータ化されるタグ付きテンプレート（`$queryRaw`）だけを使う。`$queryRawUnsafe`・`$executeRawUnsafe` は ESLint で禁止している。
- 本番の DB の構成（TLS での接続、パスワードの管理、バックアップ）は、infra を作るときに決める。本番でも同じようにユーザーを分ける。

## 開発環境

devcontainer（Docker Compose）で開発します（[ADR-014](../../plan/20261208_feat-apps-template/002-apps-template.md#adr-014-開発環境に-devcontainer-を使う)）。定義は [.devcontainer/](../../../.devcontainer/devcontainer.json) にあります。

```mermaid
flowchart LR
    subgraph host[開発者のマシン]
        vscode[VS Code]
        subgraph compose[Docker Compose]
            appc[app<br/>Node.js 24・pnpm・開発ツール]
            dbc[(db<br/>PostgreSQL 18)]
        end
    end
    vscode -->|Dev Containers| appc
    appc --> dbc
```

| 項目 | 内容 |
| --- | --- |
| 開発用コンテナ（`app`） | `mcr.microsoft.com/devcontainers/typescript-node`（Node.js 24）をもとに、jq・gh・shellcheck・gitleaks を入れる。root 以外のユーザー（`node`）で動かす |
| DB コンテナ（`db`） | `postgres`（18）。ポートはホストに公開しない。データは名前付きボリューム `db-data` に置く |
| Claude Code | CLI は Anthropic 公式の devcontainer feature で、VS Code 拡張は `anthropic.claude-code` で入れる。リポジトリの権限設定・hook（`.claude/`）はコンテナの中でも効く |
| Claude Code の設定・ログイン情報 | 名前付きボリューム `claude-config`（`/home/node/.claude`）に置き、コンテナを作り直しても残す。ホストの `~/.claude` はマウントしない。API キーはコミットされるファイルに書かない |
| ポート転送 | web: 3000、backend: 8787 |
| パスワード | `.devcontainer/initialize.sh` がコンテナの作成前にランダムに生成し、`.devcontainer/.env`（コミットしない）に保存する |
| DB の初期化 | 初回の作成時に `.devcontainer/db/init.sh` が `init.sql` を実行し、`app`・`migrator` を作る |
| イメージの固定 | ベースイメージ・PostgreSQL のイメージはダイジェストで、gitleaks はバージョンとチェックサムで固定する。Claude Code の feature は `devcontainer.json` でバージョンを指定し、ダイジェストは `.devcontainer/devcontainer-lock.json`（コミットする）で固定する |

## 関連

- [API 設計](../api/README.md)
- [DB 設計](../db/README.md)
- [計画: apps のテンプレートアプリケーション](../../plan/20261208_feat-apps-template/002-apps-template.md)
