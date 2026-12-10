import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { getConfig } from "@/config";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getConfig().APP_NAME };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  // CSP の nonce はリクエストごとに変わるため、すべてのページをリクエストのたびに描画する（ADR-022）
  await connection();
  return (
    <html lang="ja">
      <body className="min-h-svh antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
