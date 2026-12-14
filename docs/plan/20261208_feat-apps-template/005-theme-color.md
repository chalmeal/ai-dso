# テーマカラーを差し替えられるようにする

<!--
置き場所: docs/plan/YYYYMMDD_<ブランチ名（/ は - に置き換える）>/<3桁の連番>-<内容を表す英小文字のハイフン区切り>.md
（日付はそのブランチで最初の計画を作った日。連番はディレクトリごとに 001 から）
書き方・承認のルール: ai-dso/methods/develop/harness.md、ADR の書き方: ai-dso/methods/develop/adr.md
使わない節は削除せず「なし」と書く。
-->

| 項目 | 内容 |
| --- | --- |
| 状態 | 完了 |
| 作成日 | 2026-12-14 |
| 承認 | mizusawa |
| 完了日 | 2026-12-14 |
| 関連 | ブランチ `feat/apps-template`（Issue なし）、[003-app-base-features.md](003-app-base-features.md) |

## 背景・目的

- web（`apps/web`）の色は、shadcn/ui の CLI で生成した白黒（neutral）のまま入っている。テンプレートからアプリを作るときに、アプリのテーマカラーに合わせて色を変えたい。
- 今も色は `src/app/globals.css` の `:root` の CSS 変数にまとまっており、部品は役割の名前（`bg-primary` など）で色を指定している。そのため値を変えれば変わるが、次の問題がある。
  - 変え方の手順がどこにも書かれていない（アプリ名・アイコンの差し替えは README にある）。
  - テーマの値が、Tailwind の設定・書体・カーソルの規則と同じファイルに混ざっていて、どこを書き換えればよいかわかりにくい。
  - 注意の表示の黄色が Tailwind の色（`amber-*`）で直接書かれていて、テーマで変わらない。
- セットアップのときに 1 つのファイルを書き換えれば、画面全体の色を変えられるようにする。

## 対応内容

### web（`apps/web`）

| 対象 | 内容 |
| --- | --- |
| `src/app/theme.css`（新規） | テーマの色と角の丸み（`:root` の CSS 変数）だけを置く。値は今の neutral のまま（見た目は変わらない）。ファイルの先頭に、変え方の要点と手順へのリンクを書く |
| `src/app/globals.css` | `:root` の値を `theme.css` に移し、`@import "./theme.css"` で読み込む。Tailwind の色の名前（`@theme inline` の `--color-*`）に注意の色（`--color-warning`）を足す |
| 注意の色 | `theme.css` に `--warning`（注意の文字・アイコン・枠の色）を足す（既定は shadcn/ui の Colors のページの Tailwind の `amber-700`、`oklch(0.555 0.163 48.998)`。今のイベントログの表示と同じ色で、白い背景との文字のコントラストが 4.5:1 以上）。MFA の「すべての利用者に必須のため、変更できません。」の Alert（`mfa-section.tsx`）と、イベントログの「1 時間を超えています」（`event-log-table.tsx`）の `amber-*` を、`text-warning`・`border-warning/40`・`bg-warning/10` に替える |
| `src/components/ui/alert.tsx` | 注意の Alert を同じ書き方で使えるように、`variant="warning"` を足す（MFA の Alert で使う） |
| `docs/theme.md`（新規） | テーマカラーの変え方の手順（下の「手順書の内容」） |
| `README.md` | 方針の節に、色は `theme.css` で変えることと手順書へのリンクを書く。ファイルの一覧に `theme.css` と `docs/` を足す |

### 手順書の内容（`apps/web/docs/theme.md`）

- 書き換えるファイルは `src/app/theme.css` だけで、部品やページの色は変えないこと。
- 変数ごとの役割（`--primary` はボタン・強調、`--sidebar-*` はサイドバー、`--ring` はフォーカスの枠、`--destructive` はエラー、`--warning` は注意、など）。
- 配色の作り方: 値は OKLCH の形式（`oklch(...)`）で書く（CSS は HEX・HSL も受け付けるが、ほかの値と形をそろえる）。shadcn/ui の 2 つのページを使い分ける。
  - 配色を一式まとめて替えるとき: Themes のページで色を選び、生成された CSS の `:root` の値を貼り付ける（`.dark` はダークモードが対象外のため使わない）。`--warning` は shadcn/ui のテーマにないため、残す。
  - 一部の色だけ替えるとき: Colors のページ（Tailwind Colors in Every Format）で Tailwind の色を OKLCH の形式でコピーし、変数に貼る（例: `--primary` と `--sidebar-primary` を `blue-600` にする）。組になる変数（`--primary` と `--primary-foreground` など）も合わせて決める。
- 合わせて替えるもの: トップバーのアイコン（`public/app-icon.svg`。色が SVG に直接書かれている）。
- 確認すること: 文字と背景のコントラスト（本文 4.5:1 以上。`--primary` と `--primary-foreground` など、組になる変数の組み合わせ）、主な画面（ログイン・ダッシュボード・管理者設定）の見た目。
- `components.json` の `baseColor` は、shadcn/ui の CLI で部品を足すときの設定で、アプリの色には効かないこと。

### ドキュメント

| 対象 | 内容 |
| --- | --- |
| `apps/README.md` | 使い方に「アプリに合わせて変えるもの（アプリ名・アイコン・テーマカラー）」の 1 行と、web の README へのリンクを足す |
| `docs/spec/architecture/application.md` | UI の行に、色は `theme.css` の CSS 変数で決めること（ADR-026）を足す |

### 対象外

- ダークモード（今も対象外。`.dark` は使わない）。
- 起動のときに環境変数で色を変える仕組み（ADR-026）。
- 書体・角の丸み以外のデザインの変更（余白・部品の形など）。
- グラフの色（`--chart-*`）を使う画面はまだないため、値はそのまま `theme.css` に移すだけにする。
- アイコンの SVG の自動生成（手順書で差し替えを案内するだけにする）。

## 設計方針

- **色はビルドのときに決める（ADR-026）**: テーマの色はアプリごとに一度決めれば変わらず、デザインに属する値のため、CSS のファイルで持つ。環境変数で変える形にすると、起動のときに HTML に `style` を差し込む仕組みが必要になり、CSP（nonce）の設定と複雑さが増える。
- **書き換える場所を 1 つにする**: `theme.css` には値だけを置き、Tailwind・shadcn/ui の仕組み（`@theme inline` の対応づけ、バリアント）は `globals.css`・`shadcn.css` に残す。shadcn/ui のテーマの CSS をそのまま貼れる形（変数の名前と `:root`）にする。
- **部品は役割の名前で色を指定する**: 画面と部品では Tailwind の固定の色（`amber-*` など）を使わない。今回、残っている 2 か所を直す。
- 設計原則（design-principles.md）:
  - 1. 設定を環境から分離する: 不採用（色は環境ごとの設定ではなく、アプリのデザインの一部のため、コードとして持つ。環境で変える必要はない）。
  - 2〜4（バックエンドサービス・ログ・環境の差分）: 関係しない。

## セキュリティ上の考慮

### 関係する基準

- pj-sec・base-sec: 直接の該当なし（CSS の値の移動と、手順書の追加）。

### 要件・設計（ASVS L2）

- V3 Web フロントエンド: 色を起動のときに差し込む仕組みを作らないため、CSP（`style-src`）を緩める必要がない。

### 実装（OWASP Top10 2025 / IPA）

- 利用者の入力を CSS に入れる経路は作らない（色は固定のファイルだけ）。
- 新しい依存パッケージは追加しない。

### LLM Top10

- 該当なし。

## 運用への影響

- なし（見た目は今と同じ。色を変えるときは `theme.css` を書き換えてビルドし直す）。

## 未決事項

- なし

## 決定事項（ADR）

### ADR-026: テーマの色は `theme.css` の CSS 変数で決め、ビルドのときに反映する

- 状態: 採用
- 背景: テンプレートからアプリを作るときに、テーマカラーを変えたい。shadcn/ui の部品は CSS 変数（`--primary` など）で色を決めている。
- 選択肢:
  1. `theme.css` の CSS 変数を書き換え、ビルドし直す。
  2. 環境変数で色を受け取り、起動のときに HTML の `style` に差し込む。
  3. 今のまま `globals.css` の中で書き換える（手順書だけ足す）。
- 決定: 1。色はアプリのデザインに属し、環境ごとに変える値ではない。2 は CSP（nonce）との調整と仕組みが増える割に利点が小さい。3 は Tailwind の設定と混ざっていて、書き換える場所がわかりにくい。
- 影響: 色を変えるにはビルドし直す必要がある。画面と部品では Tailwind の固定の色を使わず、役割の名前（`primary`・`warning` など）で色を指定する。

## 実施記録

### 実施した内容

- web:
  - `src/app/theme.css`（新規）: `globals.css` の `:root` の値をそのまま移し、`--warning`（`amber-700`）を足した。先頭に変え方の要点を書いた。
  - `src/app/globals.css`: `theme.css` を読み込み、`@theme inline` に `--color-warning` を足した。
  - `src/components/ui/alert.tsx`: `variant="warning"` を足した。
  - MFA の Alert（`mfa-section.tsx`）を `variant="warning"` に、イベントログの「1 時間を超えています」（`event-log-table.tsx`）を `text-warning` に替えた。画面と部品に、Tailwind の固定の色は残っていない。
- ドキュメント: 手順書 `apps/web/docs/theme.md`（新規）を作った。`apps/web/README.md`（差し替えの節と一覧）、`apps/README.md`（使い方）、`docs/spec/architecture/application.md`（UI の行）を直した。
- 確認: web の lint・型チェック・テスト 125 件・ビルド・`format:check` が通った。ビルドした CSS で、テーマの値が今と同じであること、`--warning`・`text-warning`・`bg-warning/10`・`border-warning/40` が出力されることを確かめた。開発環境の CSS にも `--warning` が出ていることを確かめた。MFA の注意の Alert の見た目は、確認に使ったユーザーで表示されなかったため、ブラウザで確かめていない。

### 計画との差分

なし

### 残った課題

- Tailwind CSS はリポジトリの Markdown（手順書・README）の中のクラス名も読み取るため、手順書の例に書いた `text-amber-700`・`bg-blue-600` などの使わないクラスが CSS に少し入る。表示には影響しない。気になる場合は、`globals.css` に `@source not` で `docs/` などを読み取りの対象から外す。

## 計画の変更履歴

| 日付 | 変更内容 | 承認 |
| --- | --- | --- |
