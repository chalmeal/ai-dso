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
| `pnpm build` | ビルドする（`output: "standalone"`。静的ファイルと `public/` も standalone の中にコピーする。`content/releases/` は `next.config.ts` の `outputFileTracingIncludes` で含める） |
| `pnpm start` | ビルドしたものを起動する（`.next/standalone/web/server.js`） |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | ESLint / 型チェック / テスト |

## 認証とセッション

- ログイン・MFA・パスワードの設定などの操作は Server Actions で行い、Server Actions から backend を呼ぶ（[src/lib/session.ts](src/lib/session.ts) の `api`）。入力は画面（react-hook-form + zod）と Server Action の両方で検証し、backend でも検証する。
- セッショントークンは `__Host-session`、MFA の仮トークンは `__Host-mfa` の Cookie（`HttpOnly`・`Secure`・`SameSite=Lax`）にだけ入れ、画面の HTML・JavaScript には渡さない（ADR-018）。
- [src/proxy.ts](src/proxy.ts) は、セッションの Cookie がないままログインが必要な画面を開いたら、ログイン画面に移動する。Cookie があるかだけを見る補助で、セッションが有効かは backend が確かめる。backend が 401 を返したら `/session/expired` で Cookie を消してログイン画面に移動する。
- メールのリンク（招待・パスワード再発行）のトークンは URL のフラグメント（`#token=...`）で受け取り、読んだらアドレスバーから消す（ADR-021）。

## 書体

- 画面の書体は Noto Sans JP にそろえる（英字・数字も含む。[src/app/layout.tsx](src/app/layout.tsx) で読み込み、`globals.css` の `--font-sans` に指定する）。
- `next/font/google` を使うため、**ビルドのときに fonts.googleapis.com に接続する**。取得したフォントはアプリから配信し、利用者のブラウザは Google に接続しない（ADR-024）。ビルドの環境から接続できない場合は、`next/font/local` にフォントのファイルを置く方法に替える。

## アプリ名・アイコン・テーマカラーの差し替え

- アプリ名は設定 `APP_NAME`、トップバーのアイコンは [public/app-icon.svg](public/app-icon.svg) を差し替える（同じファイル名にする）。
- テーマカラーは [src/app/theme.css](src/app/theme.css) の CSS 変数だけを書き換える（ADR-026。手順: [docs/theme.md](docs/theme.md)）。部品やページでは Tailwind の固定の色（`bg-blue-600` など）を使わず、役割の名前（`bg-primary`・`text-warning` など）で色を指定する。

## リリース情報

- [content/releases/](content/releases/) に、1 リリース 1 ファイルの Markdown で書く。ファイル名（拡張子を除く）が詳細の URL（`/settings/releases/{slug}`）になり、英小文字・数字・ハイフン・ドットだけを使える（例: `1.2.0.md`）。
- 先頭に YAML（`---` で囲む）で、次の 3 項目だけを書く。ほかの項目・YAML のタグ・エイリアスは使えない。

  ```markdown
  ---
  version: "1.2.0"
  date: "2026-12-10"
  title: 一覧に表示するタイトル
  ---

  本文（Markdown）
  ```

- 形式が不正なファイルは画面に出さず（ログに残す）、`pnpm test` で検出する（[test/releases.test.ts](test/releases.test.ts)）。
- 本文の HTML は表示しない。リンクは `http`・`https` だけを許し、新しいタブで開く（`rel="noopener noreferrer"`）。画像は表示しない（[src/components/markdown.tsx](src/components/markdown.tsx)）。

## 利用者のアイコン

- 画面は backend を直接呼ばず、Route Handler `GET /avatars/{userId}`（[src/lib/avatar-proxy.ts](src/lib/avatar-proxy.ts)）がセッションの Cookie で backend から画像を取得して返す。画像の URL には更新日時（`?v=`）を付ける。
- アップロードは Server Action で受け、backend に multipart で送る。Server Action のボディの上限は `next.config.ts` の `serverActions.bodySizeLimit`（`2mb`。画像は 1MB まで）。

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
  - [src/hooks/use-mobile.ts](src/hooks/use-mobile.ts) は、effect の中で state を変える生成コードを `useSyncExternalStore` で書き直している（ESLint の `react-hooks/set-state-in-effect`）。
  - Sidebar の開閉の Cookie（`sidebar_state`）に `SameSite=Lax; Secure` を付けている。Sidebar の Tooltip のため、共通レイアウトを `TooltipProvider` で囲む。
  - Pagination のリンクは `<a>` ではなく `next/link` にし、表示を日本語にしている。
  - DropdownMenu の項目と Select の選択肢は、カーソルを `cursor-default` から `cursor-pointer` にしている（押せることが分かるように）。
  - Calendar（react-day-picker）は日本語の表示（`react-day-picker/locale` の `ja`）で使う。日時の入力は Popover・Calendar・時刻の Input を組み合わせた [src/components/admin/date-time-picker.tsx](src/components/admin/date-time-picker.tsx)。
- CLI がほかの依存を追加しようとしたら、計画の依存の表にあるかを確かめる。

## 管理者設定

- `/admin/` 配下（ユーザー・監査ログ・イベントログ）は、`normal` が開くと 404 の画面を表示する（[src/app/(app)/admin/layout.tsx](<src/app/(app)/admin/layout.tsx>)）。権限の確認は backend の API でも行う。
- 一覧の検索の条件は URL のクエリに入れる。決めた項目だけを backend に渡し、値の検証は backend が行う（[src/lib/admin/list-query.ts](src/lib/admin/list-query.ts)）。
- CSV でのユーザーの登録は、ユーザー登録の画面の「CSV」タブで行う（ファイルはドラッグ&ドロップでも選べる。[src/components/file-drop-zone.tsx](src/components/file-drop-zone.tsx)）。Server Action がファイルを受け取って大きさ（256KB まで）を確かめ、文字コードを判別して（UTF-8・Shift_JIS）CSV を解析し、行を JSON で backend に送る（[src/lib/csv/](src/lib/csv/)、[src/lib/admin/user-import.ts](src/lib/admin/user-import.ts)）。CSV の解析はライブラリを使わずに実装している（ADR-025）。ひな形は [public/templates/users.csv](public/templates/users.csv)。
- 一覧の表は shadcn/ui の Table と TanStack Table（[src/components/admin/data-table.tsx](src/components/admin/data-table.tsx)）。並び替え・ページングは backend で行う。
- ログの期間は Calendar の Picker で、利用者のタイムゾーンで入力し、UTC にして URL に入れる。ログの補足（`detail`）は HTML として扱わず、項目名と値をテキストで表示する。
- 監査ログの操作者は、Popover と Input で検索して選ぶ（`GET /users` を Server Action から呼ぶ）。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [src/app/](src/app/) | 画面。`(public)/` はログイン前の画面（ログイン、多要素認証、パスワード再発行の申請・再設定、初回パスワード設定）、`(app)/` はログイン後の画面（共通レイアウト、ダッシュボード、個人設定の基本情報・セキュリティ・リリース情報、管理者設定のユーザー（CSV での登録を含む）・監査ログ・イベントログ）、`avatars/` は利用者のアイコンの画像、`session/expired/` はセッションが無効なときの移動先。`theme.css` はテーマの色（アプリに合わせて書き換える）、`globals.css`・`shadcn.css` は Tailwind CSS と shadcn/ui の設定 |
| [src/components/](src/components/) | 共通の部品。`app/` は共通レイアウトの部品（サイドバー、アイコンのメニュー、個人設定・管理者設定の画面の中のメニュー）、`admin/` は管理者設定の部品（表、ページング、状態の Badge、ログの補足の表示、日時の入力）、`ui/` は shadcn/ui のコンポーネント。直下はそのほかの部品（フォームのメッセージ、ファイルのアップロードエリアなど） |
| [src/hooks/](src/hooks/) | React のフック（shadcn/ui の Sidebar が使う画面幅の判定） |
| [src/proxy.ts](src/proxy.ts) | リクエストの前の処理（CSP の nonce、ログインしていないときの移動） |
| [src/config.ts](src/config.ts) | サーバー側の設定モジュール |
| [src/instrumentation.ts](src/instrumentation.ts) | 起動時の処理（Node.js ランタイムのときだけ instrumentation-node.ts を読み込む） |
| [src/instrumentation-node.ts](src/instrumentation-node.ts) | 起動時の設定の検証（Node.js ランタイム専用） |
| [src/lib/backend.ts](src/lib/backend.ts) | backend を呼び出すクライアント（サーバー側だけ） |
| [src/lib/session.ts](src/lib/session.ts) | セッションの Cookie の読み書きと、利用者の情報を付けた backend の呼び出し |
| [src/lib/me.ts](src/lib/me.ts) | ログイン中のユーザーの情報（`GET /me`）。1 回のリクエストの中では結果を使い回す |
| [src/lib/releases.ts](src/lib/releases.ts) | リリース情報の Markdown の読み込み |
| [src/lib/admin/](src/lib/admin/) | 管理者設定の部品（API のレスポンスの形、表示名、一覧のクエリ、期間、処理時間、ユーザーの入力チェック、CSV での登録） |
| [src/lib/csv/](src/lib/csv/) | CSV の文字コードの判別（UTF-8・Shift_JIS）と解析（RFC 4180） |
| [src/lib/](src/lib/) | そのほか（CSP、クライアントの IP アドレス、Cookie の名前、画面のパスの分類、メッセージ、入力チェック、日時の表示、アイコンの画像） |
| [src/lib/logger.ts](src/lib/logger.ts) | サーバー側の構造化ログ |
| [next.config.ts](next.config.ts) | Next.js の設定（standalone、セキュリティヘッダー、Server Action のボディの上限） |
| [content/releases/](content/releases/) | リリース情報の Markdown |
| [public/](public/) | そのまま配信するファイル（トップバーのアプリのアイコン、CSV での登録のひな形） |
| [docs/](docs/) | 手順書（[テーマカラーの変え方](docs/theme.md)） |
| [components.json](components.json) | shadcn/ui の CLI の設定（`baseColor` は部品を足すときの設定で、アプリの色には効かない） |
| [postcss.config.mjs](postcss.config.mjs) | PostCSS の設定（Tailwind CSS） |
| [AGENTS.md](AGENTS.md) | `next dev` が自動で作る AI エージェント向けの Next.js の注意書き（手で編集しない） |
| [test/](test/) | テスト |
