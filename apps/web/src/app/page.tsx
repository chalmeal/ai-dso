// トップページ（サンプル）。サーバー側で backend の /health を呼び、結果を表示する。
import { connection } from "next/server";
import { getConfig } from "@/config";
import { fetchBackendHealth } from "@/lib/backend";
import { logger } from "@/lib/logger";

export default async function Home() {
  // リクエストのたびに backend を呼ぶ（ビルド時には呼ばない）
  await connection();
  const status = await fetchBackendHealth({
    baseUrl: getConfig().BACKEND_URL,
    onError: (error) =>
      logger.warn("backend health check failed", {
        error: error instanceof Error ? error.message : String(error),
      }),
  });

  return (
    <main>
      <h1>ai-dso テンプレート</h1>
      <p>backend の状態: {status === "ok" ? "正常" : "接続できません"}</p>
    </main>
  );
}
