# apps

ai-dso の手法を適用して開発するアプリケーションを置くディレクトリです。
pnpm のワークスペースのルートで、バックエンド（Hono）とフロントエンド（Next.js）のテンプレートを置いています。
構成と使う技術は [アプリケーション構成](../docs/spec/architecture/application.md) を参照してください。

## 方針

- 開発は devcontainer（[.devcontainer/](../.devcontainer/devcontainer.json)）で行う。ホストには Docker と VS Code の Dev Containers 拡張だけを入れる。
- 依存パッケージはバージョンを完全に固定し（`^`・`~` を使わない）、`pnpm-lock.yaml` をコミットする。公開から7日未満のバージョンは入れない（`pnpm-workspace.yaml`）。
- 環境変数は各アプリの `src/config.ts` だけで読む（ESLint で強制）。

## 使い方

1. VS Code でリポジトリを開き、「Dev Containers: Reopen in Container」を実行する。
   作成前に `.devcontainer/initialize.sh` が開発用 DB のパスワードと backend の `AUTH_SECRET` を生成し、作成後に依存のインストールとマイグレーションの適用まで行う。
   Claude Code はコンテナに入っている。初回だけ、コンテナの中で `claude` を実行して `/login` でログインする（ログイン情報はコンテナ専用のボリュームに残る）。
2. コンテナの中で、`apps/` から次のコマンドを実行する。

| コマンド | 内容 |
| --- | --- |
| `pnpm dev` | backend（<http://localhost:8787>）と web（<http://localhost:3000>）を開発モードで起動する |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | TypeScript の型チェック |
| `pnpm test` | テスト（devcontainer の中では DB との結合テストも行う） |
| `pnpm build` | ビルド |
| `pnpm format` / `pnpm format:check` | Prettier での整形 / 確認 |
| `pnpm audit` | 依存パッケージの既知の脆弱性の確認 |

3. アプリに合わせて、アプリ名・トップバーのアイコン・テーマカラーを変える（[web の README](web/README.md#アプリ名アイコンテーマカラーの差し替え)）。
4. 最初の管理者を招待する（`pnpm --filter backend user:invite-admin --email <メールアドレス> --name <ユーザー名>`。詳細: [backend の README](backend/README.md#最初の管理者の招待)）。

### メール（Mailpit）

devcontainer では、backend が送るメール（招待・パスワード再発行・確認コード）は開発用のメールサーバー Mailpit に届き、外部には送られません。
VS Code の「ポート」タブの `mailpit`（8025）を開くと、届いたメールを見られます。
## ローカルの設定（.env）

設定は環境変数で渡します。ローカルで値を変えたいときは、各アプリのディレクトリに `.env` を作り、
各アプリの README.md の「設定項目」の表を見ながら、変えたい項目だけを `項目名=値` の形で書きます。

```bash
# 例: backend のログを詳しくする
echo "LOG_LEVEL=debug" >> backend/.env
```

- `.env` には実際の値を書き、コミットしない（`.gitignore` の対象。base-sec §3）。
- 見本のファイル（`.env.example`）を手元で作る場合も、コミットしない（`apps/.gitignore` の対象）。設定項目の正は各アプリの README.md の表と `src/config.ts` とする。
- 設定項目を追加・変更したら、各アプリの README.md の表も更新する。
- `.env` がなくても動く。backend は `pnpm dev`・`pnpm start` のときに `.env` があれば読み込み、web は Next.js が `.env` を読み込む。
- すでに環境変数があれば、`.env` より環境変数が優先される。devcontainer では DB の接続先（`DATABASE_URL`・`MIGRATION_DATABASE_URL`）、`BACKEND_URL`、backend の認証・メールの設定を `compose.yaml` が渡すため、`.env` はログレベルなど、それ以外の項目を変えたいときに使う。
- 項目の説明は各アプリの README.md を参照する。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [backend/](backend/README.md) | バックエンド（TypeScript + Hono + Prisma） |
| [web/](web/README.md) | フロントエンド（Next.js） |
| [package.json](package.json) | ワークスペース全体のスクリプト、pnpm・Node.js のバージョン |
| [pnpm-workspace.yaml](pnpm-workspace.yaml) | ワークスペースの定義と、サプライチェーン対策の設定（`minimumReleaseAge`・`allowBuilds`・`overrides`） |
| [pnpm-lock.yaml](pnpm-lock.yaml) | lockfile |
| [.node-version](.node-version) | Node.js のバージョン |
| [.prettierrc.json](.prettierrc.json)・[.prettierignore](.prettierignore) | Prettier の設定 |
| [.gitignore](.gitignore) | コミットしないファイル（ビルドの成果物、生成した Prisma Client など） |
