# backend

TypeScript + Hono のバックエンドです。DB は PostgreSQL、ORM は Prisma を使います。
API の設計書は [docs/spec/api/](../../docs/spec/api/README.md)、構成は [アプリケーション構成](../../docs/spec/architecture/application.md) を参照してください。

## 設定項目

設定は環境変数で渡し、[src/config.ts](src/config.ts) で読み込んで検証します。必須の項目が足りない・不正な場合は起動しません。
devcontainer では、DB の接続先・認証・メールの項目（`DATABASE_URL`・`MIGRATION_DATABASE_URL`・`AUTH_SECRET`・`APP_BASE_URL`・`SMTP_HOST`・`SMTP_PORT`・`MAIL_FROM`・`TRUST_CLIENT_IP_HEADER`）を [compose.yaml](../../.devcontainer/compose.yaml) が設定します。`AUTH_SECRET` は [initialize.sh](../../.devcontainer/initialize.sh) が生成します。

ローカルで値を変えたいときは、このディレクトリに `.env` を作り、下の表の項目を `項目名=値` の形で書きます（`.env` はコミットしない）。`pnpm dev`・`pnpm start` は `.env` があれば読み込みます。すでにある環境変数のほうが優先されます（[apps/README.md](../README.md#ローカルの設定env)）。

| 項目 | 必須 | 既定値 | 説明 |
| --- | --- | --- | --- |
| `NODE_ENV` | | `development` | `development` / `test` / `production` |
| `PORT` | | `8787` | 待ち受けるポート |
| `LOG_LEVEL` | | `info` | `debug` / `info` / `warn` / `error` |
| `CORS_ALLOWED_ORIGINS` | | （空） | ブラウザから直接呼ぶことを許可するオリジン（カンマ区切り）。空なら許可しない |
| `DATABASE_URL` | ○ | | アプリ用の DB ユーザー（`app`）の接続文字列 |
| `MIGRATION_DATABASE_URL` | マイグレーション時 | | マイグレーション用の DB ユーザー（`migrator`）の接続文字列。[prisma.config.ts](prisma.config.ts) が使う |
| `APP_BASE_URL` | ○ | | web の URL。メールのリンク（招待・パスワード再発行）の元にする。リクエストの Host ヘッダーは使わない |
| `AUTH_SECRET` | ○ | | 確認コードの HMAC の鍵（32 文字以上のランダムな値）。コードやログに書かない |
| `MFA_REQUIRED` | | `true` | MFA を全員に必須にするか。`false` にすると利用者が任意で有効にする。`false` にするプロジェクトは、先に base-sec を変更する（ASVS `6.3.3`、[tailoring.md](../../ai-dso/methods/develop/tailoring.md)） |
| `SESSION_IDLE_TIMEOUT_MINUTES` | | `30` | 操作がないときのセッションの期限（分） |
| `SESSION_ABSOLUTE_TIMEOUT_HOURS` | | `12` | ログインからのセッションの最長期限（時間） |
| `TRUST_CLIENT_IP_HEADER` | | `false` | web が渡すクライアントの IP アドレス（`X-Client-IP`）を信用するか。`true` にするのは、backend を web 以外から呼べない構成のときだけ（下の「回数制限とクライアントの IP アドレス」） |
| `SMTP_HOST` | ○ | | メールの送信先の SMTP サーバー（devcontainer では Mailpit） |
| `SMTP_PORT` | | `587` | SMTP のポート |
| `SMTP_SECURE` | | `false` | 接続の最初から TLS を使うか（465 番ポートのとき `true`） |
| `SMTP_USER`・`SMTP_PASSWORD` | | （なし） | SMTP の認証。`SMTP_USER` があるときだけ認証する |
| `MAIL_FROM` | ○ | | メールの送信元のアドレス |

- 招待・パスワード再発行・確認コードの有効期限などの値は、設定ではなく [src/auth/constants.ts](src/auth/constants.ts) の定数にしている（[認証の機能設計書](../../docs/spec/feature/authentication.md)）。

## コマンド

| コマンド | 内容 |
| --- | --- |
| `pnpm dev` | 開発モードで起動する（ファイルの変更で再起動） |
| `pnpm build` / `pnpm start` | ビルド / ビルドしたものを起動する |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | ESLint / 型チェック / テスト |
| `pnpm db:generate` | Prisma Client を生成する（`pnpm install` のときにも実行される） |
| `pnpm db:migrate --name <名前>` | スキーマの変更からマイグレーションを作り、開発用 DB に適用する |
| `pnpm db:deploy` | 作成済みのマイグレーションを適用する |
| `pnpm user:invite-admin --email <メールアドレス> --name <ユーザー名>` | 最初の管理者を招待する（下の「最初の管理者の招待」） |
| `pnpm batch:cleanup` | 期限切れの認証データを削除するバッチを手動で実行する（下の「バッチ」） |

## 最初の管理者の招待

画面から最初の管理者を作る仕組みはありません（誰でも管理者になれる入り口を作らないため。ADR-020）。DB を用意したら、次のコマンドで招待します。

```bash
pnpm --filter backend user:invite-admin --email admin@example.com --name "管理者"
```

1. 招待中（`invited`）の管理者を登録し、招待メール（リンクの有効期限は 72 時間）を送る。表示されるのはユーザー ID だけで、招待のトークンは表示しない。
2. 届いたメールのリンクを開き、パスワードを設定する。devcontainer では、メールは Mailpit（VS Code の「ポート」の `mailpit`）で見られる。
3. ログインする。`MFA_REQUIRED=true`（既定）なら、メールで届く確認コードを入力する。

## 回数制限とクライアントの IP アドレス

- ログイン・確認コード・パスワード再発行などの IP アドレスごとの回数制限は、プロセスのメモリで数える（[src/auth/rate-limit.ts](src/auth/rate-limit.ts)）。複数台で動かすときは、`RateLimiter` を共有のストア（Redis など）で数える実装に替える。
- ブラウザは web だけを呼ぶため、backend から見た接続元は web になる。利用者の IP アドレスは、web が `X-Client-IP` で渡す。`TRUST_CLIENT_IP_HEADER=true` にするのは、backend を web 以外から呼べない（ネットワークで閉じている）ときだけにする。web 側の設定は [web の README](../web/README.md) の `TRUSTED_PROXY_COUNT` を参照。
- アカウントのロック（10 回の失敗で 15 分）と、同じメールアドレスへの再発行のメールの上限（1 時間に 3 通）は DB で数えるため、複数台でも働く。
- パスワードの変更と MFA の無効化での、現在のパスワードの誤りは、ユーザーごとに 15 分で 5 回まで（2 つの操作を合わせて数える。メモリで数える）。

## 利用者のアイコン

- `PUT /me/avatar` は multipart/form-data の `file` で受け取る。PNG・JPEG・WebP の 1MB までで、形式はファイルの先頭のバイトで判定する（ファイル名・Content-Type は使わない。SVG は受け付けない。[src/users/avatar.ts](src/users/avatar.ts)）。
- 画像は DB（`users.avatar_image`）にそのまま保存する。**画像に含まれるメタデータ（撮影場所などの Exif）は消さない**（画面で利用者に案内している）。消す必要があるプロジェクトは、画像の処理のライブラリを追加して保存の前に消す。
- リクエストのボディの上限は 64KB で、`PUT /me/avatar` だけ 1MB と multipart の分（16KB）にしている（[src/app.ts](src/app.ts)）。
- `GET /users/{userId}/avatar` は、ログイン中のユーザーなら誰のアイコンでも返す（画面の表示に使う）。`X-Content-Type-Options: nosniff` と `Cache-Control: private, max-age=300` を付ける。

## ユーザー管理（管理者）

- `/users`（アイコンの取得を除く）・`/user-import-validations`・`/user-imports`・`/audit-logs`・`/event-logs` は `admin` だけが使える。
- ユーザーの検索（`q`）は名前・メールアドレスの部分一致で、`%`・`_` はワイルドカードではなく文字として扱う。
- 自分自身のロールの変更と無効化はできない（管理者が 0 人にならないため）。
- ロールの変更・無効化・メールアドレスの変更では、そのユーザーのセッションを失効する。無効化・メールアドレスの変更では、使っていないトークンも無効にする。
- メールは DB のコミットのあとに送る。送れなくても登録・更新は取り消さず、`invitationEmailSent: false` を返す（招待の再送だけは 500 を返す）。
- CSV での登録（`/user-import-validations`・`/user-imports`）は、web が CSV を読み取って送る行（JSON・1〜100 件）を受け取る。1 行でも誤りがあれば何も登録せず、誤りを行番号・項目・理由で返す。登録は 1 つのトランザクションで行い、招待メールを送れなかった人は `invitationFailures` で返す（[src/routes/user-imports.ts](src/routes/user-imports.ts)）。

## バッチ

- [src/batch/cleanup-expired-auth-data.ts](src/batch/cleanup-expired-auth-data.ts): 期限切れの認証データ（セッション・トークン・確認コード）を削除する（[設計書](../../docs/spec/batch/cleanup-expired-auth-data.md)）。本番は backend と同じイメージで `node dist/batch/cleanup-expired-auth-data.js` を実行する。スケジュールは infra で決める。
- 結果は [イベントログ](../../docs/spec/feature/logs.md)に記録する（[src/events/event-log.ts](src/events/event-log.ts)）。終了コードは成功 0、失敗 1。
- 二重起動は PostgreSQL のアドバイザリーロック（`pg_try_advisory_xact_lock`）で防ぐ。ロックを取ったトランザクションを処理の終わりまで開いておき、削除は別の接続で 1,000 件ずつコミットする。

## テーブルの追加

1. [docs/spec/db/](../../docs/spec/db/README.md) にテーブルの設計書を書く。
2. [prisma/schema.prisma](prisma/schema.prisma) にモデルを追加する（`@@map`・`@map` で db の記載ルールの名前に合わせる）。
3. `pnpm db:migrate --name <名前>` でマイグレーションを作り、`prisma/migrations/` をコミットする。

## 実装のルール

- 環境変数は `src/config.ts` だけで読む。
- エラーは [共通エラー定義](../../docs/spec/api/errors.md) の形式で返す。処理の中では `AppError` を投げる。
- 生の SQL は `$queryRaw`（タグ付きテンプレート）だけを使う。`$queryRawUnsafe`・`$executeRawUnsafe` は ESLint で禁止している。
- ログは `src/logger.ts` で JSON を標準出力に出す。認証情報・個人情報を出さない。
- リクエストの入力は zod で検証する。ボディは [src/validation.ts](src/validation.ts) の `jsonBody` で検証し、共通エラーの `VALIDATION_ERROR` で返す。
- パスワード・トークン・確認コードは、ログ・監査ログ・レスポンスに含めない。監査ログは [src/audit/audit-log.ts](src/audit/audit-log.ts) の `recordAudit` で記録する。
- 認証が必要なルートは [src/middleware/auth.ts](src/middleware/auth.ts) の `requireSession`（とロールが必要なら `requireRole`）を使う。
- `users` の `avatar_image` は、Prisma Client の全体の設定（`omit`）で既定では読まない（ADR-023）。必要なときだけ明示して読む。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [src/index.ts](src/index.ts) | エントリーポイント（設定の検証、起動、終了処理） |
| [src/app.ts](src/app.ts) | Hono アプリの組み立て（ミドルウェア、ルート、共通エラーハンドラー） |
| [src/config.ts](src/config.ts) | 設定モジュール |
| [src/logger.ts](src/logger.ts) | 構造化ログ |
| [src/errors.ts](src/errors.ts) | 共通エラーの形式と `AppError` |
| [src/db.ts](src/db.ts) | Prisma Client の生成 |
| [src/context.ts](src/context.ts) | アプリの依存（設定・DB・メール・回数制限・時計）とリクエストごとの値の型 |
| [src/validation.ts](src/validation.ts) | リクエストのボディ・クエリ・パスパラメータの検証 |
| [src/pagination.ts](src/pagination.ts) | 一覧の API のページングと期間の確認 |
| [src/auth/](src/auth/) | 認証の部品（パスワードのハッシュと方針、トークン・確認コード、セッション、MFA、回数制限、業務ルールの定数） |
| [src/mail/](src/mail/) | メールの送信（SMTP）とテンプレート |
| [src/audit/](src/audit/) | 監査ログの記録 |
| [src/events/](src/events/) | イベントログの記録 |
| [src/batch/](src/batch/) | バッチ（期限切れの認証データの削除） |
| [src/users/](src/users/) | ユーザーの入力チェックと登録（1 人ずつと CSV で共通）、招待（招待のトークンとメール）、レスポンスの形、状態の遷移、アイコンの画像の形式の判定 |
| [src/middleware/](src/middleware/) | ミドルウェア（リクエストログ、クライアントの情報、認証・認可） |
| [src/routes/](src/routes/) | ルート（`/health`、`/public-settings`、`/sessions`、`/mfa-verifications`、`/mfa-codes`、`/password-reset-requests`、`/password-resets`、`/invitation-acceptances`、`/me`、`/users`、`/user-import-validations`、`/user-imports`、`/audit-logs`、`/event-logs`） |
| [src/scripts/](src/scripts/) | CLI（最初の管理者の招待） |
| [data/](data/README.md) | よく使われるパスワードの一覧（パスワードの方針の確認に使う） |
| `src/generated/` | 生成した Prisma Client（コミットしない） |
| [prisma/](prisma/schema.prisma) | Prisma のスキーマとマイグレーション |
| [prisma.config.ts](prisma.config.ts) | Prisma CLI の設定 |
| [test/](test/) | テスト（`*.integration.test.ts` は DB を使う結合テスト） |
