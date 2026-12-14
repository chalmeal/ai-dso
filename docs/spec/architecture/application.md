# アプリケーション構成

`apps/` のアプリケーションの構成と、使う技術・DB の製品とバージョン、開発環境をまとめます。
AWS などのインフラ面の構成は、infra を作るときに `overview.md` などに書きます（[記載ルール](conventions.md)）。

認証・メールの送信・バッチ・Mailpit などは [計画 003](../../plan/20261208_feat-apps-template/003-app-base-features.md) で実装する予定の内容で、実装が終わるまでは設計としての記載です。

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
    smtp[SMTP サーバー<br/>開発環境は Mailpit]
    user -->|HTTPS| web
    web -->|サーバー側から HTTP| backend
    backend -->|Prisma| db
    backend -->|SMTP| smtp
```

- backend の URL（`BACKEND_URL`）はブラウザに渡さない。
- backend の CORS は許可リスト方式で、既定では許可しない（ブラウザから直接呼ばない）。
- backend はメール（招待・パスワード再発行・MFA の確認コード）を SMTP で送る。送信先は設定（`SMTP_HOST` など）で切り替える。

## 認証とセッション

ログインの状態は、backend が DB（[sessions](../db/tables/sessions.md)）で管理し、web が Cookie で持ちます（[ADR-018](../../plan/20261208_feat-apps-template/003-app-base-features.md#adr-018-セッションは-backend-が-db-で管理しweb-が-__host--cookie-で持つ)）。
詳しいルールは [認証の機能設計](../feature/authentication.md) を参照してください。

```mermaid
sequenceDiagram
    participant browser as ブラウザ
    participant web as web
    participant backend as backend
    browser->>web: Cookie: __Host-session=<トークン>
    web->>backend: Authorization: Bearer <トークン><br/>X-Client-IP・X-Client-User-Agent
    backend->>backend: トークンのハッシュで sessions を引き、期限とユーザーの状態・ロールを確かめる
    backend-->>web: 結果
    web-->>browser: 画面
```

- セッションのトークンは backend が発行し、DB にはハッシュだけを保存する。ブラウザには `__Host-session` Cookie（`HttpOnly`・`Secure`・`SameSite=Lax`）で渡す。
- 認証・認可の判断は backend が API ごとに行う。web のログイン画面への移動やメニューの出し分けは、利用者の補助とする。
- web は、クライアントの IP アドレスと User-Agent を `X-Client-IP`・`X-Client-User-Agent` で backend に渡す。backend は、設定 `TRUST_CLIENT_IP_HEADER=true` のときだけ `X-Client-IP` を信用する。backend を web 以外から呼べないようにするネットワークの制限は、infra で行う。
- web は、リクエストごとに nonce を作って CSP（`script-src 'self' 'nonce-...' 'strict-dynamic'` など）を付ける（[ADR-022](../../plan/20261208_feat-apps-template/003-app-base-features.md#adr-022-web-に-nonce-を使う-csp-を付けるadr-015-を置き換える)）。

## 構成要素

| 構成要素 | 技術 | 用途 | ソース | 備考 |
| --- | --- | --- | --- | --- |
| web | Next.js（App Router） | 画面の表示、backend の呼び出し | [apps/web/](../../../apps/web/README.md) | `output: "standalone"` でビルドする |
| backend | Hono（`@hono/node-server`） | API、業務ロジック、DB へのアクセス | [apps/backend/](../../../apps/backend/README.md) | API の設計書は [api/](../api/README.md) |
| DB | PostgreSQL | データの保存 | [apps/backend/prisma/](../../../apps/backend/prisma/schema.prisma) | テーブルの設計書は [db/](../db/README.md) |
| SMTP サーバー | 本番は infra で決める。開発環境は Mailpit | メールの送信 | — | backend だけが使う |
| バッチ | backend と同じコンテナイメージ | 定期的な処理 | [apps/backend/](../../../apps/backend/README.md) | バッチの設計書は [batch/](../batch/README.md)。スケジュール実行の仕組みは infra で決める |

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
| パスワードのハッシュ | Argon2id（`@node-rs/argon2`） | [計画 003](../../plan/20261208_feat-apps-template/003-app-base-features.md) |
| メールの送信 | nodemailer（SMTP） | 計画 003 |
| UI | Tailwind CSS v4、shadcn/ui（Radix UI）、lucide-react、Sonner。色は web の `src/app/theme.css` の CSS 変数で決め、ビルドのときに反映する（ADR-026） | 計画 003、計画 005 |
| フォーム | react-hook-form、`@hookform/resolvers`、zod | 計画 003 |
| 一覧の表 | `@tanstack/react-table` | 計画 003 |
| リリース情報の表示 | react-markdown、yaml | 計画 003 |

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
            mailc[mailpit<br/>開発用のメールサーバー]
        end
    end
    vscode -->|Dev Containers| appc
    appc --> dbc
    appc -->|SMTP| mailc
```

| 項目 | 内容 |
| --- | --- |
| 開発用コンテナ（`app`） | `mcr.microsoft.com/devcontainers/typescript-node`（Node.js 24）をもとに、jq・gh・shellcheck・gitleaks を入れる。root 以外のユーザー（`node`）で動かす |
| DB コンテナ（`db`） | `postgres`（18）。ポートはホストに公開しない。データは名前付きボリューム `db-data` に置く |
| Claude Code | CLI は Anthropic 公式の devcontainer feature で、VS Code 拡張は `anthropic.claude-code` で入れる。リポジトリの権限設定・hook（`.claude/`）はコンテナの中でも効く |
| Claude Code の設定・ログイン情報 | 名前付きボリューム `claude-config`（`/home/node/.claude`）に置き、コンテナを作り直しても残す。ホストの `~/.claude` はマウントしない。API キーはコミットされるファイルに書かない |
| メールのコンテナ（`mailpit`） | Mailpit。backend が送ったメールを受け取り、Web の画面で見せる。開発専用で、本番では使わない。SMTP のポートはホストに公開しない |
| ポート転送 | web: 3000、backend: 8787、Mailpit の Web の画面: 8025 |
| パスワード・鍵 | `.devcontainer/initialize.sh` がコンテナの作成前に、DB のパスワードと `AUTH_SECRET`（確認コードの HMAC の鍵）をランダムに生成し、`.devcontainer/.env`（コミットしない）に保存する |
| DB の初期化 | 初回の作成時に `.devcontainer/db/init.sh` が `init.sql` を実行し、`app`・`migrator` を作る |
| イメージの固定 | ベースイメージ・PostgreSQL・Mailpit のイメージはダイジェストで、gitleaks はバージョンとチェックサムで固定する。Claude Code の feature は `devcontainer.json` でバージョンを指定し、ダイジェストは `.devcontainer/devcontainer-lock.json`（コミットする）で固定する |

## 関連

- [API 設計](../api/README.md)
- [DB 設計](../db/README.md)
- [バッチ設計](../batch/README.md)
- [認証の機能設計](../feature/authentication.md)
- [計画: apps のテンプレートアプリケーション](../../plan/20261208_feat-apps-template/002-apps-template.md)
- [計画: テンプレートアプリケーションの基本機能](../../plan/20261208_feat-apps-template/003-app-base-features.md)
