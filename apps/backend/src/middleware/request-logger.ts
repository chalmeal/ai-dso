// リクエストログ。メソッド・パス・ステータス・処理時間だけを記録する。
// クエリ文字列・ボディ・ヘッダー（認証情報を含みうる）は記録しない。
import type { MiddlewareHandler } from "hono";
import type { Logger } from "../logger.js";

export function requestLogger(logger: Logger): MiddlewareHandler {
  return async (c, next) => {
    const start = performance.now();
    await next();
    logger.info("request", {
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Math.round(performance.now() - start),
    });
  };
}
