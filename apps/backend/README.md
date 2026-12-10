# backend

TypeScript + Hono のバックエンドです。DB は PostgreSQL、ORM は Prisma を使います。
API の設計書は [docs/spec/api/](../../docs/spec/api/README.md)、構成は [アプリケーション構成](../../docs/spec/architecture/application.md) を参照してください。

## 設定項目

設定は環境変数で渡し、[src/config.ts](src/config.ts) で読み込んで検証します。必須の項目が足りない・不正な場合は起動しません。
devcontainer では、`DATABASE_URL`・`MIGRATION_DATABASE_URL` を [compose.yaml](../../.devcontainer/compose.yaml) が設定します。

ローカルで値を変えたいときは、このディレクトリに `.env` を作り、下の表の項目を `項目名=値` の形で書きます（`.env` はコミットしない）。`pnpm dev`・`pnpm start` は `.env` があれば読み込みます。すでにある環境変数のほうが優先されます（[apps/README.md](../README.md#ローカルの設定env)）。

| 項目 | 必須 | 既定値 | 説明 |
| --- | --- | --- | --- |
| `NODE_ENV` | | `development` | `development` / `test` / `production` |
| `PORT` | | `8787` | 待ち受けるポート |
| `LOG_LEVEL` | | `info` | `debug` / `info` / `warn` / `error` |
| `CORS_ALLOWED_ORIGINS` | | （空） | ブラウザから直接呼ぶことを許可するオリジン（カンマ区切り）。空なら許可しない |
| `DATABASE_URL` | ○ | | アプリ用の DB ユーザー（`app`）の接続文字列 |
| `MIGRATION_DATABASE_URL` | マイグレーション時 | | マイグレーション用の DB ユーザー（`migrator`）の接続文字列。[prisma.config.ts](prisma.config.ts) が使う |

## コマンド

| コマンド | 内容 |
| --- | --- |
| `pnpm dev` | 開発モードで起動する（ファイルの変更で再起動） |
| `pnpm build` / `pnpm start` | ビルド / ビルドしたものを起動する |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | ESLint / 型チェック / テスト |
| `pnpm db:generate` | Prisma Client を生成する（`pnpm install` のときにも実行される） |
| `pnpm db:migrate --name <名前>` | スキーマの変更からマイグレーションを作り、開発用 DB に適用する |
| `pnpm db:deploy` | 作成済みのマイグレーションを適用する |

## テーブルの追加

1. [docs/spec/db/](../../docs/spec/db/README.md) にテーブルの設計書を書く。
2. [prisma/schema.prisma](prisma/schema.prisma) にモデルを追加する（`@@map`・`@map` で db の記載ルールの名前に合わせる）。
3. `pnpm db:migrate --name <名前>` でマイグレーションを作り、`prisma/migrations/` をコミットする。

## 実装のルール

- 環境変数は `src/config.ts` だけで読む。
- エラーは [共通エラー定義](../../docs/spec/api/errors.md) の形式で返す。処理の中では `AppError` を投げる。
- 生の SQL は `$queryRaw`（タグ付きテンプレート）だけを使う。`$queryRawUnsafe`・`$executeRawUnsafe` は ESLint で禁止している。
- ログは `src/logger.ts` で JSON を標準出力に出す。認証情報・個人情報を出さない。
- リクエストの入力は zod で検証する。Hono のルートで検証するときは `@hono/zod-validator` を追加する。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [src/index.ts](src/index.ts) | エントリーポイント（設定の検証、起動、終了処理） |
| [src/app.ts](src/app.ts) | Hono アプリの組み立て（ミドルウェア、ルート、共通エラーハンドラー） |
| [src/config.ts](src/config.ts) | 設定モジュール |
| [src/logger.ts](src/logger.ts) | 構造化ログ |
| [src/errors.ts](src/errors.ts) | 共通エラーの形式と `AppError` |
| [src/db.ts](src/db.ts) | Prisma Client の生成 |
| [src/middleware/](src/middleware/) | ミドルウェア（リクエストログ） |
| [src/routes/](src/routes/) | ルート（`/health`） |
| `src/generated/` | 生成した Prisma Client（コミットしない） |
| [prisma/](prisma/schema.prisma) | Prisma のスキーマとマイグレーション |
| [prisma.config.ts](prisma.config.ts) | Prisma CLI の設定 |
| [test/](test/) | テスト（`*.integration.test.ts` は DB を使う結合テスト） |
