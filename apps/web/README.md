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
| `APP_NAME` | | `ai-dso テンプレート` | 画面に表示するアプリ名（50 文字以内） |
| `TRUSTED_PROXY_COUNT` | | `0` | web の前段にある、`X-Forwarded-For` に接続元を追加するリバースプロキシ（ロードバランサーなど）の数。利用者の IP アドレスは `X-Forwarded-For` の右からこの数番目を使い、backend に `X-Client-IP` で渡す。`0` は前段がないとき（開発環境）で右端を使うが、利用者が自分で `X-Forwarded-For` を送ると IP アドレスを偽れる。本番では実際のプロキシの数を設定する |

## コマンド

| コマンド | 内容 |
| --- | --- |
| `pnpm dev` | 開発モードで起動する（<http://localhost:3000>） |
| `pnpm build` | ビルドする（`output: "standalone"`。静的ファイルも standalone の中にコピーする） |
| `pnpm start` | ビルドしたものを起動する（`.next/standalone/web/server.js`） |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | ESLint / 型チェック / テスト |

## 認証とセッション

- ログイン・MFA・パスワードの設定などの操作は Server Actions で行い、Server Actions から backend を呼ぶ（[src/lib/session.ts](src/lib/session.ts) の `api`）。入力は画面（react-hook-form + zod）と Server Action の両方で検証し、backend でも検証する。
- セッショントークンは `__Host-session`、MFA の仮トークンは `__Host-mfa` の Cookie（`HttpOnly`・`Secure`・`SameSite=Lax`）にだけ入れ、画面の HTML・JavaScript には渡さない（ADR-018）。
- [src/proxy.ts](src/proxy.ts) は、セッションの Cookie がないままログインが必要な画面を開いたら、ログイン画面に移動する。Cookie があるかだけを見る補助で、セッションが有効かは backend が確かめる。backend が 401 を返したら `/session/expired` で Cookie を消してログイン画面に移動する。
- メールのリンク（招待・パスワード再発行）のトークンは URL のフラグメント（`#token=...`）で受け取り、読んだらアドレスバーから消す（ADR-021）。

## セキュリティヘッダー

| ヘッダー | 値 | 付ける場所 |
| --- | --- | --- |
| `Content-Security-Policy` | `script-src 'self' 'nonce-<リクエストごと>' 'strict-dynamic'`、`frame-ancestors 'none'`、`object-src 'none'`、`base-uri 'self'`、`form-action 'self'` など | [src/proxy.ts](src/proxy.ts)（[src/lib/csp.ts](src/lib/csp.ts)） |
| `X-Content-Type-Options` | `nosniff` | [next.config.ts](next.config.ts) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | [next.config.ts](next.config.ts) |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | [next.config.ts](next.config.ts) |

- CSP はリクエストごとに nonce を作って付ける（ADR-022。ADR-015 を置き換える）。そのため、すべてのページをリクエストのたびに描画する（ルートのレイアウトで `connection()` を呼ぶ）。
- 開発モード（`pnpm dev`）だけ、React がエラーの表示に使うため `'unsafe-eval'` を足す。本番のビルドでは足さず、`upgrade-insecure-requests` を付ける（HTTPS で公開する前提。ビルドしたものを `http://localhost` で開くと、画像などの読み込みが HTTPS に切り替わって失敗することがある）。
- `style-src` は `'unsafe-inline'` を許す。React の `style` 属性と、sonner・input-otp が実行時に追加する `<style>` を nonce では許可できないため。スクリプトの実行は nonce で制限する。
- XSS は React の自動エスケープで防ぐ。`dangerouslySetInnerHTML` は ESLint で禁止している。
- `X-Powered-By` は出さない。

## UI（shadcn/ui）

- shadcn/ui の CLI（4.23.1、スタイル `radix-nova`）で生成したコンポーネントを [src/components/ui/](src/components/ui/) に置いている。設定は [components.json](components.json)。
- CLI の生成するコードのうち、次の点を直している（承認した依存だけを使うため）。コンポーネントを追加するときも同じように直す。
  - `cn` は `cn` パッケージではなく、[src/lib/utils.ts](src/lib/utils.ts)（clsx + tailwind-merge）から読み込む。
  - `shadcn/tailwind.css` は import せず、使う部分を [src/app/shadcn.css](src/app/shadcn.css) に写している。
  - sonner は next-themes を使わない（ダークモードは対象外）。
- CLI がほかの依存を追加しようとしたら、計画の依存の表にあるかを確かめる。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [src/app/](src/app/) | 画面。`(public)/` はログイン前の画面（ログイン、多要素認証、パスワード再発行の申請・再設定、初回パスワード設定）、`(app)/` はログイン後の画面（ダッシュボード）、`session/expired/` はセッションが無効なときの移動先。`globals.css`・`shadcn.css` はスタイル |
| [src/components/](src/components/) | 共通の部品。`ui/` は shadcn/ui のコンポーネント |
| [src/proxy.ts](src/proxy.ts) | リクエストの前の処理（CSP の nonce、ログインしていないときの移動） |
| [src/config.ts](src/config.ts) | サーバー側の設定モジュール |
| [src/instrumentation.ts](src/instrumentation.ts) | 起動時の処理（Node.js ランタイムのときだけ instrumentation-node.ts を読み込む） |
| [src/instrumentation-node.ts](src/instrumentation-node.ts) | 起動時の設定の検証（Node.js ランタイム専用） |
| [src/lib/backend.ts](src/lib/backend.ts) | backend を呼び出すクライアント（サーバー側だけ） |
| [src/lib/session.ts](src/lib/session.ts) | セッションの Cookie の読み書きと、利用者の情報を付けた backend の呼び出し |
| [src/lib/me.ts](src/lib/me.ts) | ログイン中のユーザーの情報（`GET /me`） |
| [src/lib/](src/lib/) | そのほか（CSP、クライアントの IP アドレス、Cookie の名前、画面のパスの分類、メッセージ、入力チェック） |
| [src/lib/logger.ts](src/lib/logger.ts) | サーバー側の構造化ログ |
| [next.config.ts](next.config.ts) | Next.js の設定（standalone、セキュリティヘッダー） |
| [components.json](components.json) | shadcn/ui の CLI の設定 |
| [postcss.config.mjs](postcss.config.mjs) | PostCSS の設定（Tailwind CSS） |
| [AGENTS.md](AGENTS.md) | `next dev` が自動で作る AI エージェント向けの Next.js の注意書き（手で編集しない） |
| [test/](test/) | テスト |
