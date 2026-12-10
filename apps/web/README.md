# web

Next.js（App Router）のフロントエンドです。backend にはサーバー側からだけアクセスし、backend の URL はブラウザに渡しません。
構成は [アプリケーション構成](../../docs/spec/architecture/application.md) を参照してください。

## 設定項目

設定は環境変数で渡し、[src/config.ts](src/config.ts) で読み込んで検証します。サーバーの起動時に検証し（[src/instrumentation-node.ts](src/instrumentation-node.ts)）、不正な場合は起動しません。
ブラウザに渡る `NEXT_PUBLIC_` の付いた設定は使っていません。

ローカルで値を変えたいときは、このディレクトリに `.env` を作り、下の表の項目を `項目名=値` の形で書きます（`.env` はコミットしない）。Next.js が `.env` を読み込みます。すでにある環境変数のほうが優先されます（[apps/README.md](../README.md#ローカルの設定env)）。

| 項目 | 必須 | 既定値 | 説明 |
| --- | --- | --- | --- |
| `BACKEND_URL` | ○ | | backend の URL（サーバー側だけで使う）。devcontainer では `http://localhost:8787` |
| `LOG_LEVEL` | | `info` | `debug` / `info` / `warn` / `error` |

## コマンド

| コマンド | 内容 |
| --- | --- |
| `pnpm dev` | 開発モードで起動する（<http://localhost:3000>） |
| `pnpm build` | ビルドする（`output: "standalone"`。静的ファイルも standalone の中にコピーする） |
| `pnpm start` | ビルドしたものを起動する（`.next/standalone/web/server.js`） |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | ESLint / 型チェック / テスト |

## セキュリティヘッダー

[next.config.ts](next.config.ts) で、すべてのページに付けます。

| ヘッダー | 値 |
| --- | --- |
| `Content-Security-Policy` | `frame-ancestors 'none'; object-src 'none'; base-uri 'self'` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |

- nonce を使う CSP（`script-src` の制限）は付けていない（[ADR-015](../../docs/plan/20261208_feat-apps-template/002-apps-template.md#adr-015-web-に-nonce-を使う-csp-を付けず静的なセキュリティヘッダーだけを付ける)）。ASVS L2 以上を目指す場合は見直す。
- XSS は React の自動エスケープで防ぐ。`dangerouslySetInnerHTML` は ESLint で禁止している。
- `X-Powered-By` は出さない。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [src/app/](src/app/) | 画面（トップページ、エラー画面、404 画面） |
| [src/config.ts](src/config.ts) | サーバー側の設定モジュール |
| [src/instrumentation.ts](src/instrumentation.ts) | 起動時の処理（Node.js ランタイムのときだけ instrumentation-node.ts を読み込む） |
| [src/instrumentation-node.ts](src/instrumentation-node.ts) | 起動時の設定の検証（Node.js ランタイム専用） |
| [src/lib/backend.ts](src/lib/backend.ts) | backend を呼び出すクライアント（サーバー側だけ） |
| [src/lib/logger.ts](src/lib/logger.ts) | サーバー側の構造化ログ |
| [next.config.ts](next.config.ts) | Next.js の設定（standalone、セキュリティヘッダー） |
| [AGENTS.md](AGENTS.md) | `next dev` が自動で作る AI エージェント向けの Next.js の注意書き（手で編集しない） |
| [test/](test/) | テスト |
