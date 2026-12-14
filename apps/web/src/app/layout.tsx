import type { Metadata } from "next";
import { Noto_Sans_JP } from "next/font/google";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { getConfig } from "@/config";
import "./globals.css";

// 画面の書体は Noto Sans JP にそろえる（英字・数字も含む）。ビルドのときに Google Fonts から取得し、
// アプリ自身から配信する（利用者のブラウザは Google に接続しない。CSP の font-src 'self' のまま）。
// 可変フォントのため太さは指定しない。日本語の文字は、文字の範囲ごとに分けたファイルを使う分だけ読み込む
const notoSansJp = Noto_Sans_JP({ subsets: ["latin"], variable: "--font-noto-sans-jp" });

export async function generateMetadata(): Promise<Metadata> {
  return { title: getConfig().APP_NAME };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  // CSP の nonce はリクエストごとに変わるため、すべてのページをリクエストのたびに描画する（ADR-022）
  await connection();
  return (
    <html lang="ja" className={notoSansJp.variable}>
      <body className="min-h-svh antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
