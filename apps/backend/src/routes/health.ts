// GET /health（設計書: docs/spec/api/health/get-health.md）
// DB への接続を確認し、成功なら 200、失敗なら 503 を返す。
// DB の情報（エラー内容・接続先）はレスポンスに含めず、ログにだけ出す。
import { Hono } from "hono";
import { serializeError, type Logger } from "../logger.js";

/** DB に接続できるかを確認する。接続できなければ例外を投げる */
export type DatabasePing = () => Promise<void>;

export const HEALTH_TIMEOUT_MS = 2000;

export function healthRoute(ping: DatabasePing, logger: Logger, timeoutMs = HEALTH_TIMEOUT_MS) {
  const route = new Hono();
  route.get("/", async (c) => {
    try {
      await withTimeout(ping(), timeoutMs);
      return c.json({ status: "ok" }, 200);
    } catch (error) {
      logger.error("health check failed: database is unavailable", {
        error: serializeError(error),
      });
      return c.json({ status: "unavailable" }, 503);
    }
  });
  return route;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
