// backend を呼び出すクライアント。サーバー側だけで使う（BACKEND_URL はブラウザに渡さない。ADR-010）。
import "server-only";
import { z } from "zod";

export type BackendHealth = "ok" | "unavailable";

const healthSchema = z.object({ status: z.enum(["ok", "unavailable"]) });

export interface BackendClientOptions {
  baseUrl: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  onError?: (error: unknown) => void;
}

/** backend の GET /health を呼び、状態を返す。呼び出しに失敗したら unavailable とする */
export async function fetchBackendHealth({
  baseUrl,
  fetch: fetchImpl = fetch,
  timeoutMs = 3000,
  onError,
}: BackendClientOptions): Promise<BackendHealth> {
  try {
    const res = await fetchImpl(new URL("/health", baseUrl), {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return "unavailable";
    return healthSchema.parse(await res.json()).status;
  } catch (error) {
    onError?.(error);
    return "unavailable";
  }
}
