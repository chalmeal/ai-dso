// ログイン前の画面の共通レイアウト（中央にカードを置く）。
import type { ReactNode } from "react";
import { getConfig } from "@/config";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6">
      <p className="text-lg font-semibold">{getConfig().APP_NAME}</p>
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}
