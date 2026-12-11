# apps のテンプレートアプリケーション（backend: Hono + Prisma / web: Next.js）の作成

<!--
ディレクトリ: YYYYMMDD_<ブランチ名（/ は - に置き換える）>/、ファイル名: <3桁の連番>-<内容を表す英小文字のハイフン区切り>.md
書き方・承認のルール: ai-dso/methods/develop/harness.md、ADR の書き方: ai-dso/methods/develop/adr.md
使わない節は削除せず「なし」と書く。
-->

| 項目 | 内容 |
| --- | --- |
| 状態 | 完了 |
| 作成日 | 2026-12-08 |
| 承認 | mizusawa |
| 完了日 | 2026-12-10 |
| 関連 | ブランチ `feat/apps-template`（Issue なし）、[001-plan-directory-layout.md](001-plan-directory-layout.md) |

## 背景・目的

- `apps/` は README.md だけで、アプリケーションのひな形がない。ai-dso を適用する各プロジェクトが、毎回ゼロから構成・セキュリティ設定・設計原則の適用を考える必要がある。
- ai-dso の基準（base-sec、設計原則、API の共通ルール）をはじめから満たした、最小限のテンプレートアプリケーションを用意する。プロジェクトはこれをもとに機能を足していける。
- 構成は、バックエンド（`apps/backend`、TypeScript + Hono）とフロントエンド（`apps/web`、Next.js）の2つとし、DB に PostgreSQL、ORM に Prisma を使う。

## 対応内容

### ワークスペース（`apps/` 直下）

| ファイル | 内容 |
| --- | --- |
| `apps/package.json` | ワークスペース全体のスクリプト（`dev` / `build` / `lint` / `format` / `typecheck` / `test` を `pnpm -r` で実行）、`packageManager`（pnpm のバージョン固定）、`engines`（Node.js 24） |
| `apps/pnpm-workspace.yaml` | ワークスペースの定義（`backend`・`web`）と、pnpm のサプライチェーン対策の設定（下記「セキュリティ上の考慮」） |
| `apps/pnpm-lock.yaml` | lockfile（コミットする） |
| `apps/.npmrc` は作らない | 認証情報を含みうるファイルのため。pnpm の設定は `pnpm-workspace.yaml` に書く |
| `apps/.node-version` | Node.js のバージョン（24） |
| `apps/.gitignore` | `node_modules/`・`dist/`・`.next/`・`coverage/` など |
| `apps/.prettierrc.json`・`apps/.prettierignore` | Prettier の共通設定 |
| `apps/README.md` | 概要と一覧の更新（手順は各アプリの README.md に分ける） |

### バックエンド（`apps/backend`）

| ファイル | 内容 |
| --- | --- |
| `package.json`・`tsconfig.json`・`eslint.config.js`・`vitest.config.ts` | 依存・TypeScript（strict）・ESLint（typescript-eslint）・Vitest の設定 |
| `.env.example` | 設定項目の例（値はダミー） |
| `src/config.ts` | 設定モジュール。環境変数をここでだけ読み、zod で検証する。足りない・不正な場合は起動を失敗させる |
| `src/logger.ts` | 構造化ログ（JSON）を標準出力に出すロガー。ログレベルは設定で切り替える |
| `src/app.ts` | Hono アプリの組み立て（ミドルウェア・ルート・共通エラーハンドラー）。テストから `app.request()` で呼べるよう、起動処理と分ける |
| `src/index.ts` | エントリーポイント（`@hono/node-server` で起動し、SIGTERM で正常終了する） |
| `src/middleware/request-logger.ts` | リクエストログ（メソッド・パス・ステータス・処理時間）。クエリ・ボディ・認証ヘッダーは記録しない |
| `src/errors.ts` | [共通エラー定義](../../spec/api/errors.md) の形式の `AppError` と、エラーレスポンスの生成 |
| `src/db.ts` | Prisma Client の生成。`@prisma/adapter-pg` を使い、接続先は `src/config.ts` から受け取る。クエリログは出さない |
| `prisma/schema.prisma` | Prisma のスキーマ（PostgreSQL）。テンプレートではモデル（テーブル）を定義しない。モデルを追加するときは `@@map`・`@map` で [db の記載ルール](../../spec/db/conventions.md)（スネークケース・複数形・共通カラム）に合わせることをコメントで示す |
| `prisma/migrations/` | マイグレーション（コミットする） |
| `prisma.config.ts` | Prisma の設定。マイグレーションは `MIGRATION_DATABASE_URL`（`migrator` ユーザー）で接続する |
| `src/routes/health.ts` | `GET /health`（ヘルスチェック）。`SELECT 1` で DB への接続を確認し、成功なら 200 `{"status":"ok"}`、失敗なら 503 `{"status":"unavailable"}` を返す。DB の情報（エラー内容・接続先）は返さず、ログにだけ記録する |
| `test/*.test.ts` | ヘルスチェック（DB の成功・失敗）、404・500 の共通エラー形式、設定の検証の単体テスト。DB への接続を確かめる結合テスト（devcontainer の PostgreSQL を使う） |
| `README.md` | 概要、設定項目の一覧、起動・テスト方法 |

設定項目（予定）: `NODE_ENV`、`PORT`、`LOG_LEVEL`、`CORS_ALLOWED_ORIGINS`（カンマ区切りの許可リスト）、`DATABASE_URL`（アプリ用の `app` ユーザー）、`MIGRATION_DATABASE_URL`（マイグレーション用の `migrator` ユーザー。マイグレーションのときだけ使う）

スクリプト（予定）: `db:generate`（Prisma Client の生成）、`db:migrate`（開発用のマイグレーションの作成・適用）、`db:deploy`（作成済みのマイグレーションの適用）

### フロントエンド（`apps/web`）

| ファイル | 内容 |
| --- | --- |
| `package.json`・`tsconfig.json`・`eslint.config.mjs`・`vitest.config.ts`・`next.config.ts` | 依存・TypeScript（strict）・ESLint（eslint-config-next）・Vitest・Next.js の設定。セキュリティヘッダーは `next.config.ts` の `headers()` で付ける（下記「セキュリティ上の考慮」） |
| `.env.example` | 設定項目の例（値はダミー） |
| `src/config.ts` | サーバー側の設定モジュール（`server-only`）。zod で検証する |
| `src/lib/backend.ts` | バックエンドを呼び出すクライアント（サーバー側だけで使う） |
| `src/app/layout.tsx`・`src/app/page.tsx` | トップページ。サーバー側でバックエンドの `/health` を呼んで結果を表示するサンプル |
| `src/app/error.tsx`・`src/app/not-found.tsx` | エラー画面（内部情報を表示しない） |
| `test/*.test.ts` | 設定の検証、バックエンドクライアントの単体テスト |
| `README.md` | 概要、設定項目の一覧、起動・テスト方法 |

設定項目（予定）: `BACKEND_URL`（サーバー側だけで使い、`NEXT_PUBLIC_` は付けない）、`LOG_LEVEL`

### 開発環境（`.devcontainer/`）

| ファイル | 内容 |
| --- | --- |
| `.devcontainer/devcontainer.json` | リポジトリ全体の開発環境の定義。`compose.yaml` の `app` サービスで開発する。web（3000）・backend（8787）のポート転送、作成前の処理（`initialize.sh`）、作成後の処理（`scripts/setup.sh` の実行、`apps/` での `pnpm install --frozen-lockfile`、マイグレーションの適用） |
| `.devcontainer/compose.yaml` | 開発用コンテナ（`app`）と PostgreSQL 18（`db`）。PostgreSQL のイメージはダイジェストで固定する。DB のポートはホストに公開せず、コンテナ間のネットワークだけで使う。データは名前付きボリュームに置く |
| `.devcontainer/initialize.sh` | ホスト側でコンテナの作成前に実行する。`.devcontainer/.env` がなければ、DB のユーザーごとのパスワードをランダムに生成して保存する（`.env` は既存の `.gitignore` の対象） |
| `.devcontainer/db/init.sql` | DB の初回作成時に、`migrator`（スキーマの作成・変更ができる）と `app`（データの読み書き SELECT・INSERT・UPDATE・DELETE だけ）のユーザーを作る。パスワードは環境変数から受け取り、ファイルには書かない |
| `.devcontainer/Dockerfile` | ベースイメージは `mcr.microsoft.com/devcontainers/typescript-node`（Node.js 24）をダイジェストで固定する。リポジトリのスクリプトが使う jq・gh・shellcheck・gitleaks を入れる（gitleaks はセキュリティ CI と同じくチェックサムを検証して入れる）。pnpm は corepack で有効にする |

- ホストのマシンには Node.js・pnpm を入れない。Docker（このマシンでは colima）と VS Code の Dev Containers 拡張だけを使う。

### API 設計書（`docs/spec/api/`）

| ファイル | 内容 |
| --- | --- |
| `docs/spec/api/health/get-health.md` | ヘルスチェック API（`GET /health`）の設計書。[記載ルール](../../spec/api/conventions.md)のひな形で書く。認証は不要（死活監視から呼ばれるため）。レスポンスは `{"status":"ok"}` だけとし、バージョンなどの内部情報は返さない |
| `docs/spec/api/README.md` | API 一覧に追加する |

### システム構成の設計書（`docs/spec/architecture/`）

| ファイル | 内容 |
| --- | --- |
| `docs/spec/architecture/application.md` | アプリケーションの構成: 構成要素（web・backend・PostgreSQL）と構成図、使う技術とバージョン（Node.js・PostgreSQL など）、DB のユーザーと権限、開発環境（devcontainer）の構成。AWS などのインフラ面は infra を作るときに書く |
| `docs/spec/architecture/conventions.md` | 「ファイルの分け方・命名」の表に `application.md`（アプリケーションの構成と、使う技術・DB の製品とバージョン）を追加する。[db の記載ルール](../../spec/db/conventions.md)が求める「DB の製品とバージョン」の書き先を `application.md` とする |
| `docs/spec/architecture/README.md` | 一覧に `application.md` を追加する |

### その他

- `README.md`（ルート）: ディレクトリ・ファイル一覧に `.devcontainer/` を追加する。
- `docs/plan/README.md`: この計画と ADR を一覧に追加する。

### 対象外

- 認証・認可などの業務機能と、業務のテーブル（テンプレートには入れない）
- 本番の DB の構成（TLS での接続、シークレットの管理、バックアップ）。infra を作るときに決める
- `infra/`（デプロイ先の構成・IaC）、本番用の Dockerfile（`.devcontainer/Dockerfile` は開発環境用）
- apps 用の CI（lint・テスト・依存の脆弱性検査）と、Dependabot の npm 対応。`.github/` の変更になるため、別の作業として行う（下記「運用への影響」）
- ヘルスチェック API と `application.md` 以外の `docs/spec/` の設計書（画面・機能・テーブル・インフラの構成など）。テンプレートなので、プロジェクトが機能を作るときに書く

## 設計方針

### 構成と責務

```mermaid
flowchart LR
    browser[ブラウザ] --> web[apps/web<br/>Next.js]
    web -->|サーバー側から HTTP| backend[apps/backend<br/>Hono]
    backend -->|Prisma| db[(PostgreSQL)]
```

- ブラウザは web だけにアクセスし、web がサーバー側（Server Components / Route Handlers）から backend を呼ぶ。backend の URL はブラウザに渡さない。
- 業務ロジックとデータへのアクセスは backend に置き、web は画面の表示と backend の呼び出しだけを受け持つ。DB に接続するのは backend だけとする。
- backend の CORS は、ブラウザから直接呼ぶ場合のために許可リスト方式で用意しておく（既定は許可なし）。

### 設計原則（[design-principles.md](../../../ai-dso/methods/develop/design-principles.md)）の採否

| 原則 | 採否 | 適用内容 |
| --- | --- | --- |
| 1. 設定を環境から分離する | 採用 | 環境変数を読むのは `src/config.ts` だけにし、zod で検証する。不足・不正な値があれば起動時にすぐ止める。環境ごとの設定ファイルは作らない |
| 2. バックエンドサービスを付け替え可能にする | 採用 | web から見た backend の接続先は `BACKEND_URL`、backend から見た DB の接続先は `DATABASE_URL` で切り替える。開発用と本番用でコードを分けない |
| 3. ログをイベントストリームとして扱う | 採用 | JSON のログを標準出力に出す。ファイルへの書き込みやローテーションはしない。ログレベルは `LOG_LEVEL` で切り替える。機密情報は出さない |
| 4. 環境の差分を最小化する | 採用（一部） | 開発環境を devcontainer で揃え、開発でも本番と同じ PostgreSQL を使う。Node.js のバージョンを `.node-version`・`engines` で、依存を lockfile で揃える。ビルドの成果物を使い回す方式は、infra・CI を作るときに決める |

### 技術構成

| 項目 | 選定 |
| --- | --- |
| ランタイム | Node.js 24 LTS |
| 開発環境 | devcontainer（Docker Compose） |
| DB | PostgreSQL 18 |
| ORM | Prisma（`@prisma/adapter-pg`） |
| パッケージ管理 | pnpm（`apps/` をワークスペースのルートにする） |
| 言語 | TypeScript（strict） |
| backend | Hono + `@hono/node-server`、入力検証は zod（`@hono/zod-validator`）、開発時は tsx で起動、ビルドは tsc |
| web | Next.js（App Router、`output: "standalone"`） |
| テスト | Vitest |
| lint・整形 | ESLint（flat config）+ Prettier |

- 各ライブラリは実装時点の最新安定版を使い、バージョンを完全に固定する（`^` / `~` を使わない）。

## セキュリティ上の考慮

### 関係する基準

- base-sec §2: ASVS L1 を満たす。テンプレートには認証・個人情報を扱う機能を入れないため、L2 の対象はない。
- base-sec §3: `.env.example` にはダミー値だけを書く。`.env` は既存の `.gitignore` の対象。
- base-sec §4: 依存パッケージのバージョンを固定し、lockfile をコミットする。
- pj-sec: 記入がないため、追加の基準はない。
- [db の記載ルール](../../spec/db/conventions.md)のセキュリティ上の確認事項: アプリが接続に使う DB ユーザーの権限を必要な操作に限定する。

### 要件・設計（ASVS L1）

| 章 | 対応 |
| --- | --- |
| V1・V2 エンコーディング・バリデーション | backend の入力は zod で検証する。web は React の自動エスケープを使い、`dangerouslySetInnerHTML` を使わない |
| V3 Web フロントエンド | `next.config.ts` で静的なヘッダーを付ける: CSP（`frame-ancestors 'none'; object-src 'none'; base-uri 'self'`）、`X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`、`Permissions-Policy`。`X-Powered-By` は出さない（`poweredByHeader: false`）。nonce を使う CSP（`script-src` の制限）は付けない（ADR-015）。L1 の要件ではなく、XSS の根本的解決（IPA）は React の自動エスケープで満たすため |
| V4 API と Web サービス | backend は `secureHeaders` を使い、JSON だけを受け付ける。CORS は許可リストにないオリジンを拒否する |
| V13 構成 | 本番ではデバッグ情報を出さない。設定は起動時に検証する。アプリの DB ユーザー（`app`）はデータの読み書きだけとし、スキーマを変更できるのはマイグレーション用のユーザー（`migrator`）だけにする |
| V16 ログとエラー処理 | エラーは[共通エラー定義](../../spec/api/errors.md)の形式で返し、スタックトレースなどの内部情報を返さない（ログにだけ記録する）。ログに認証情報・個人情報を出さない |

### 実装（OWASP Top10 2025 / IPA）

- A01: CORS の許可リスト（既定は許可なし）。
- A02: セキュリティヘッダーを付け、エラーメッセージに詳細を出さない。
- A03: バージョン固定と lockfile に加え、pnpm の `minimumReleaseAge`（7日。Dependabot の cooldown と揃える）で、公開直後の版を入れないようにする。依存パッケージのインストール時スクリプトは、pnpm の既定どおり許可したものしか実行しない（`onlyBuiltDependencies` で許可するのは Prisma など必要なものだけ）。
- A05: 入力検証と、React の自動エスケープ（IPA: XSS の根本的解決）。SQL は Prisma のパラメータ化されたクエリだけで組み立てる（IPA: SQL インジェクションの根本的解決）。`$queryRawUnsafe`・`$executeRawUnsafe` は使わず、ESLint の `no-restricted-properties` で禁止する。
- A09: 構造化ログを標準出力に出す。機密情報は出さない。Prisma のクエリログは、パラメータに個人情報が入りうるため出さない。
- A10: 共通エラーハンドラーで未処理の例外を拾い、500 の共通形式で返す。設定が不正なら起動しない（フェイルクローズ）。

### 開発環境（devcontainer）

- コンテナは root 以外のユーザー（`node`）で動かす。`privileged`・Docker ソケットのマウントは使わない。
- ホストの認証情報のディレクトリ（`~/.ssh`・`~/.aws` など）はマウントしない。`.env` はイメージに入れない。
- 開発用の DB のパスワードもコードに書かず、`initialize.sh` がランダムに生成して `.devcontainer/.env`（コミットしない）に保存する（base-sec §3）。DB のポートはホストに公開しない。
- ベースイメージ・PostgreSQL のイメージはダイジェストで固定し、コンテナに入れるツールはバージョンを固定してチェックサムを検証する（base-sec §4、A03・A08）。
- コンテナの中でも、コミット前セキュリティレビューと git hooks はそのまま動く（`scripts/setup.sh` を作成後に実行する）。

### LLM Top10

- アプリには AI 機能を入れない。AI が依存パッケージを選ぶため、追加するのは計画に書いた主要なパッケージ（とその公式のプラグイン）だけにする。存在しないパッケージや似た名前のパッケージを入れないよう、インストール後に lockfile で確認する。

## 運用への影響

- 開発は devcontainer で行う。ホストには Docker と VS Code の Dev Containers 拡張が必要になる（手順は `apps/README.md` に書く）。
- マイグレーションは `MIGRATION_DATABASE_URL` を使って `db:deploy` で適用する。本番での実行方法（デプロイのどの段階で行うか）は infra・CI を作るときに決める。
- ベースイメージ・PostgreSQL のイメージ・ツールのバージョンは固定のため、定期的に更新する。Dependabot の devcontainer 対応は、apps 用の CI と同じ別の作業で検討する。
- 今回は apps 用の CI を作らないため、lint・テスト・依存の脆弱性検査は手元での実行だけになる。apps 用の CI（`pnpm audit` などを含む）と Dependabot の npm 対応は、続けて別の作業（chore）で行うことを推奨する。

## 未決事項

なし（作成前に次のとおり回答を受けた）

- パッケージマネージャー: pnpm
- Node.js: 24 LTS
- テスト・lint: Vitest + ESLint + Prettier
- 開発環境: devcontainer を使う（ホストに Node.js は入れない）
- nonce を使う CSP: 付けない（基準上は必須ではないため）
- ヘルスチェック API の設計書: 作る
- DB: PostgreSQL 18、ORM: Prisma
- サンプルのテーブル: 作らない
- ヘルスチェックで DB への接続を確認する
- DB の製品とバージョンなどは `docs/spec/architecture/application.md` に書く（`overview.md` ではなく）

## 決定事項（ADR）

### ADR-010: テンプレートのアプリケーションを backend（Hono）と web（Next.js）の2つにする

- 状態: 採用
- 背景: `apps/` に置くテンプレートの構成と技術を決める必要があった。
- 選択肢: 1. backend（Hono）と web（Next.js）に分ける 2. Next.js だけで、API も Route Handlers に書く
- 決定: 1。業務ロジックとデータへのアクセスは backend に置き、web は表示と、サーバー側からの backend 呼び出しを受け持つ。backend の URL はブラウザに渡さない。2 は、API を画面以外から呼ぶ場合や、backend だけをスケールさせたい場合に分けにくいため選ばなかった。
- 影響: 2つのアプリをデプロイ・運用する必要がある。web と backend の間の通信（認証・TLS）は、infra を設計するときに決める。

### ADR-011: パッケージ管理に pnpm を使い、`apps/` をワークスペースのルートにする。Node.js は 24 LTS とする

- 状態: 採用
- 背景: backend と web の依存と実行環境を管理する方法を決める必要があった。
- 選択肢: 1. pnpm workspace 2. npm で、アプリごとに独立させる
- 決定: 1。依存の扱いが厳密で（宣言していない依存は使えない）、インストール時スクリプトの制限や `minimumReleaseAge` などのサプライチェーン対策がある。ワークスペースのルートは、リポジトリのルートではなく `apps/` にし、アプリ以外のファイルと分ける。Node.js は 24 LTS とし、`.node-version`・`engines`・`packageManager` で固定する。
- 影響: Dependabot の npm 対応では `directory: /apps` を指定する。Node.js 24 のサポートが終わる前に、次の LTS への移行を計画する。

### ADR-012: テストに Vitest、lint・整形に ESLint と Prettier を使う

- 状態: 採用
- 背景: テンプレートのテスト・lint・整形のツールを決める必要があった。
- 選択肢: 1. Vitest + ESLint + Prettier 2. Vitest + Biome
- 決定: 1。Next.js の公式の ESLint 設定（eslint-config-next）を使えるため。Biome は速いが、Next.js 向けのルールが揃っていないため選ばなかった。
- 影響: lint と整形で2つのツールの設定を保守する。

### ADR-013: テンプレートで設計原則の Config・Backing services・Logs・Dev/prod parity を採用する

- 状態: 採用
- 背景: [design-principles.md](../../../ai-dso/methods/develop/design-principles.md) はプロジェクト裁量のため、テンプレートでの採否を決める必要があった。
- 決定: 4つとも採用する。設定は各アプリの `src/config.ts` だけで読み、起動時に検証する。ログは JSON で標準出力に出す。Dev/prod parity のうち、ビルドの成果物を環境間で使い回す方式は、infra・CI を作るときに決める。
- 影響: テンプレートから作るプロジェクトは、環境変数を直接読まず、設定モジュールに項目を追加する。

### ADR-014: 開発環境に devcontainer を使う

- 状態: 採用
- 背景: 開発に必要な Node.js・pnpm・セキュリティレビュー用のツール（jq・gh・shellcheck・gitleaks）を、開発者のマシンによらず揃える必要があった。
- 選択肢: 1. devcontainer 2. 各開発者のマシンに直接入れる（バージョンは `.node-version` などで指定する）
- 決定: 1。Docker Compose で開発用コンテナと PostgreSQL を立てる。イメージをダイジェストで、ツールをバージョンとチェックサムで固定し、全員が同じ環境で開発する。開発用の DB のパスワードは作成時にランダムに生成し、リポジトリに含めない。2 は、マシンごとにバージョンや入っているツールがずれやすいため選ばなかった。
- 影響: 開発者のマシンに Docker が必要になる。イメージとツールの更新を定期的に行う。

### ADR-015: web に nonce を使う CSP を付けず、静的なセキュリティヘッダーだけを付ける

- 状態: 廃止（ADR-022 で置き換え）
- 背景: テンプレートの web に、どこまでのセキュリティヘッダーを付けるかを決める必要があった。nonce を使う CSP はスクリプトの実行を強く制限できるが、ページをリクエストのたびに描画する必要があり、静的な生成ができなくなる。
- 選択肢: 1. nonce を使う CSP を付ける 2. nonce を使わない静的なヘッダー（`frame-ancestors`・`object-src`・`base-uri` だけの CSP と、`X-Content-Type-Options` など）だけを付ける
- 決定: 2。base-sec の必須は ASVS L1 で、CSP によるスクリプトの制限は L1 の要件ではない。リポジトリの基準（base-sec・pj-sec）にも CSP の定めはない。XSS の根本的解決（IPA）は、React の自動エスケープと `dangerouslySetInnerHTML` を使わないことで満たす。
- 影響: XSS が起きたときの被害を CSP で抑える多層防御はない。プロジェクトが ASVS L2 以上を目指す場合や、pj-sec で CSP を求める場合は、nonce を使う CSP を見直す。

### ADR-016: DB に PostgreSQL、ORM に Prisma を使う

- 状態: 採用
- 背景: テンプレートで使う DB と、backend から DB を扱う方法を決める必要があった。
- 決定: DB は PostgreSQL 18、ORM は Prisma（ドライバーアダプター `@prisma/adapter-pg`）とする。開発でも本番と同じ PostgreSQL を使う（設計原則 4）。テーブル名・カラム名は `@@map`・`@map` で db の記載ルールに合わせる。生の SQL は、パラメータ化されるタグ付きテンプレート（`$queryRaw`）だけを使う。DB の製品とバージョンは `docs/spec/architecture/application.md` に書く。
- 影響: スキーマとマイグレーションは Prisma で管理する。Prisma・PostgreSQL のメジャーバージョンの更新は、計画を立てて行う。

### ADR-017: アプリ用とマイグレーション用で DB ユーザーを分ける

- 状態: 採用
- 背景: アプリが接続に使う DB ユーザーの権限を、必要な操作に限定する必要がある（db の記載ルールのセキュリティ上の確認事項）。
- 選択肢: 1. 1つのユーザーでアプリとマイグレーションを行う 2. アプリ用（`app`）とマイグレーション用（`migrator`）に分ける
- 決定: 2。`app` はデータの読み書き（SELECT・INSERT・UPDATE・DELETE）だけ、`migrator` はスキーマの作成・変更もできるようにする。接続先は `DATABASE_URL`・`MIGRATION_DATABASE_URL` で分ける。1 は、SQL インジェクションなどでアプリが乗っ取られたときにテーブルの削除・変更までできてしまうため選ばなかった。
- 影響: 新しいテーブルに `app` の権限を付ける必要がある（`migrator` が作るテーブルへの既定の権限を `ALTER DEFAULT PRIVILEGES` で付ける）。本番でも同じようにユーザーを分ける。

## 実施記録

### 実施したこと

- 対応内容のとおり、`.devcontainer/`、`apps/`（ワークスペース・backend・web）、`docs/spec/architecture/application.md`、`docs/spec/api/health/get-health.md` を作り、関係する README.md と記載ルールの一覧を更新した。
- 使ったバージョン（いずれも 2026-12-10 時点で、公開から7日以上経った最新の安定版）

| 項目 | バージョン |
| --- | --- |
| Node.js | 24（ベースイメージ `typescript-node:24-trixie`、ダイジェスト固定） |
| PostgreSQL | 18.7（`postgres:18-trixie`、ダイジェスト固定） |
| pnpm | 12.26.0 |
| hono / @hono/node-server | 4.13.23 / 2.1.11 |
| Prisma（prisma・@prisma/client・@prisma/adapter-pg） | 7.10.1 |
| Next.js / React | 16.5.0 / 19.3.1 |
| TypeScript | 6.0.3 |
| ESLint / typescript-eslint | 9.39.5 / 8.74.0 |
| Vitest / Prettier / zod | 5.1.2 / 3.10.1 / 4.6.7 |
| gitleaks | 8.30.1（セキュリティ CI と同じ。x64・arm64 のチェックサムを検証） |

### 確認したこと（devcontainer と同じ compose 構成の中で実施）

- `pnpm install --frozen-lockfile`、`lint`、`typecheck`、`format:check`、`test`（backend 16 件・web 7 件。DB との結合テストを含む）、`build` が成功した。
- `pnpm audit` で既知の脆弱性がないこと（下記の overrides の後）。lockfile の直接の依存が package.json と一致し、取得元がすべて npm レジストリであること。
- backend: `/health` が 200 `{"status":"ok"}` を返すこと。DB を止めると 503 `{"status":"unavailable"}` を返し、DB の再起動後に 200 に戻ること。404 が共通エラー形式で返ること。`secureHeaders` のヘッダーが付くこと。許可していないオリジンに CORS のヘッダーを返さないこと。
- web: トップページで backend の状態が表示されること（DB の停止中は「接続できません」）。セキュリティヘッダー（CSP・`X-Content-Type-Options`・`Referrer-Policy`・`Permissions-Policy`）が付き、`X-Powered-By` が出ないこと。
- 設定の fail fast: backend は `DATABASE_URL` がないと終了コード 1 で止まること。web は `BACKEND_URL` がないと終了コード 1 で止まること。どちらもエラーに値を出さないこと。
- DB の権限（ADR-017）: `app` は `migrator` が作ったテーブルを読み書きでき、削除・変更はできないこと。`app` はテーブルを作れないこと（結合テスト）。
- ログに DB のパスワードが出ていないこと。ShellCheck（`initialize.sh`・`db/init.sh`）と gitleaks（追加したファイル）で指摘がないこと。

### 計画との差分とその理由

| 差分 | 理由 |
| --- | --- |
| ビルドスクリプトの許可を `onlyBuiltDependencies` ではなく `allowBuilds` で設定した。esbuild・prisma・@prisma/engines のスクリプトはすべて許可していない | pnpm 12 で設定名が変わったため。スクリプトを実行しなくても、tsx と Prisma（generate・migrate）が動くことを確認した |
| `pnpm-workspace.yaml` に `overrides`（`effect: 3.22.3`）を追加した | `pnpm audit` で High（GHSA-7589-6fvf-x4pw、effect の ReDoS）が見つかったため。`@prisma/config@7.10.1` が `effect@3.20.0` に固定している。Prisma の CLI が設定ファイルを読むときだけ使う依存で、悪用される可能性は低いが、修正版に上げても Prisma の generate・migrate・テストが動くことを確認した。Prisma が修正版を使うようになったら削除する |
| TypeScript は 7 系ではなく 6.0.3、ESLint は 10 系ではなく 9.39.5 にした | typescript-eslint・eslint-config-next が TypeScript 7 に、eslint-config-next のプラグイン（react・import・jsx-a11y）が ESLint 10 に対応していないため。ESLint 9 は非推奨（deprecated）の表示が出るので、eslint-config-next が ESLint 10 に対応したら上げる |
| hono は 5.0.0 ではなく 4.13.23 にした | 5.0.0 は公開から7日経っていないため（`minimumReleaseAge`） |
| `.devcontainer/db/init.sh` を追加した | PostgreSQL の初期化で、パスワードを psql の変数として `init.sql` に渡すため。`init.sql` は初期化用のディレクトリの外にマウントし、変数なしで実行されないようにした |
| `.env.example` はコミットしない（`apps/.gitignore` で対象外にした。ルートの `.gitignore` の方針は変えていない）。開発者は各アプリの README.md の設定項目の表を見て `.env` を作る運用とし、backend の `dev`・`start` は `.env` があれば読み込む（`--env-file-if-exists=.env`）ようにした。手順は `apps/README.md` に書いた | 完了後に人間の指示を受けて変更した。設定項目の正は README.md の表と `src/config.ts` とする。環境変数のほうが `.env` より優先されることを確認した |
| `@hono/zod-validator` を入れなかった | 入力を受け取る API がまだなく、使わない依存になるため。入力を受け取るルートを作るときに入れる（backend の README.md に記載） |
| `prisma/migrations/` はまだない | テンプレートにモデルがなく、マイグレーションが作られないため。モデルを追加したときに作られる |
| web に `src/instrumentation.ts`（起動時の設定の検証）を追加した | Next.js で fail fast にするため。Next.js は instrumentation の例外では終了しないため、設定が不正なら明示的に終了する |
| web の `build`・`start` を standalone の出力に合わせた | `output: "standalone"` では `next start` が使えないため。`build` で静的ファイルを standalone の中にコピーし、`start` は `.next/standalone/web/server.js` を起動する |
| `compose.yaml` に `NEXT_TELEMETRY_DISABLED`・`PNPM_CONFIG_STORE_DIR` を追加した | Next.js の利用データを外部に送らないため。pnpm のストアがリポジトリの直下（`.pnpm-store/`）に作られないため |
| ESLint で `process.env` の直接の参照（設定モジュール以外）と、web の `dangerouslySetInnerHTML` を禁止した | 設計原則 1 と ADR-015（XSS 対策を React の自動エスケープに頼る）をレビューに頼らず強制するため |
| `docs/spec/db/conventions.md` の「DB の製品とバージョン」の書き先のリンクを `application.md` にした | 完了後に人間の指示を受けて変更した（計画の対象外だったため） |
| Markdown を Prettier の対象から外した | リポジトリのほかのドキュメントの書き方に合わせるため |

### 残った課題

- apps 用の CI（lint・テスト・`pnpm audit`）と、Dependabot の npm・devcontainer（イメージ）への対応。`.github/` の変更として別の作業で行う。
- eslint-config-next が ESLint 10 に対応したら ESLint を上げる。Prisma が effect の修正版を使うようになったら `overrides` を削除する。

## 計画の変更履歴

| 日付 | 変更内容 | 承認 |
| --- | --- | --- |
