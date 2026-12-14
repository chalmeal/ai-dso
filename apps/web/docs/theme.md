# テーマカラーの変え方

テンプレートからアプリを作るときに、画面の色をアプリのテーマカラーに合わせる手順です。
色は [src/app/theme.css](../src/app/theme.css) の CSS 変数で決めています（ADR-026）。書き換えるのはこのファイルだけで、部品やページの色は変えません。
既定は shadcn/ui の neutral（白黒）です。ダークモードは対象外です。

## 変数の役割

| 変数 | 使われる場所 |
| --- | --- |
| `--background` / `--foreground` | 画面の背景と本文の文字 |
| `--card` / `--card-foreground` | カード・Alert の背景と文字 |
| `--popover` / `--popover-foreground` | メニュー・選択肢・ダイアログ・通知（Sonner）の背景と文字 |
| `--primary` / `--primary-foreground` | 主なボタン・強調の背景と、その上の文字 |
| `--secondary` / `--secondary-foreground` | 補助のボタンの背景と文字 |
| `--muted` / `--muted-foreground` | 控えめな背景と、補足の文字（案内・説明） |
| `--accent` / `--accent-foreground` | マウスを乗せた項目・選んだ項目の背景と文字 |
| `--destructive` | エラー・削除など危険な操作 |
| `--warning` | 注意の案内（エラーではないもの）。shadcn/ui のテーマにはない、このテンプレートで足した変数 |
| `--border` / `--input` | 枠線と、入力欄の枠線 |
| `--ring` | フォーカスの枠 |
| `--sidebar` / `--sidebar-foreground` | サイドバーの背景と文字 |
| `--sidebar-primary` / `--sidebar-primary-foreground` | サイドバーの強調の色 |
| `--sidebar-accent` / `--sidebar-accent-foreground` | サイドバーの選んでいる項目・マウスを乗せた項目 |
| `--sidebar-border` / `--sidebar-ring` | サイドバーの枠線とフォーカスの枠 |
| `--chart-1`〜`--chart-5` | グラフ（今は使う画面がない） |
| `--radius` | 角の丸み |

`/` でつないだ変数は組です。背景の色を変えたら、その上の文字の色も合わせて決めます。

## 手順

1. 値は OKLCH の形式（`oklch(明るさ 彩度 色相)`）で書きます。CSS は HEX・HSL も受け付けますが、ほかの値と形をそろえます。
2. 色を選び、`theme.css` に貼ります。shadcn/ui の 2 つのページを使い分けます。
   - **配色を一式まとめて替えるとき**: shadcn/ui の Themes のページで色を選び、生成された CSS の `:root` の値を `theme.css` の `:root` に貼り付けます。
     - `.dark` の部分は使いません（ダークモードは対象外）。
     - `--warning` は shadcn/ui のテーマにないため、消さずに残します。
   - **一部の色だけ替えるとき**: shadcn/ui の Colors のページ（Tailwind Colors in Every Format）で Tailwind の色を OKLCH の形式でコピーし、変数に貼ります。
     - 例: 主な色を青にする場合は、`--primary`・`--sidebar-primary`・`--ring` を `blue-600` に、`--primary-foreground`・`--sidebar-primary-foreground` を白（`oklch(1 0 0)` など）にします。
3. トップバーのアイコン [public/app-icon.svg](../public/app-icon.svg) も合わせて替えます。色が SVG に直接書かれているため、`theme.css` を変えても変わりません。
4. `pnpm dev` で画面を開き、次の「確認すること」を確かめます。本番用には `pnpm build` でビルドし直します（色はビルドのときに CSS に入ります）。

## 確認すること

- 文字と背景のコントラストが、本文で 4.5:1 以上あること（WCAG 2.2 の AA）。組になる変数（`--primary` と `--primary-foreground`、`--background` と `--foreground`、`--background` と `--muted-foreground`、`--background` と `--warning` など）を、コントラストを計る道具（ブラウザの開発者ツールなど）で確かめます。
- 主な画面の見た目: ログイン、ダッシュボード（サイドバー・トップバー・アイコンのメニュー）、個人設定のセキュリティ（MFA の注意の表示）、管理者設定（表・Badge・ダイアログ・日時の入力）、エラーの表示、完了の通知。
- フォーカスの枠（`--ring`）が、Tab キーで移ったときに見えること。

## 注意

- 部品やページでは、Tailwind の固定の色（`bg-blue-600`・`text-amber-700` など）を使わず、役割の名前（`bg-primary`・`text-warning` など）で色を指定します。固定の色はテーマを変えても変わりません。
- `components.json` の `baseColor` は、shadcn/ui の CLI で部品を足すときの設定です。アプリの色には効きません。
- 新しい役割の色が必要になったら、`--warning` と同じように `theme.css` に変数を足し、[src/app/globals.css](../src/app/globals.css) の `@theme inline` に `--color-<名前>: var(--<名前>);` を足します。
