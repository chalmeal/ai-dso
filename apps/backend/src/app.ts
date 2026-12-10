// Hono アプリの組み立て。起動処理（index.ts）と分け、テストから app.request() で呼べるようにする。
import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import type { Config } from "./config.js";
import { AppError, codeFromStatus, errorBody, errorStatus } from "./errors.js";
import { serializeError, type Logger } from "./logger.js";
import { requestLogger } from "./middleware/request-logger.js";
import { healthRoute, type DatabasePing } from "./routes/health.js";

export interface AppDependencies {
  config: Pick<Config, "CORS_ALLOWED_ORIGINS">;
  logger: Logger;
  ping: DatabasePing;
}

export function createApp({ config, logger, ping }: AppDependencies) {
  const app = new Hono();

  app.use(requestLogger(logger));
  app.use(secureHeaders());
  // 許可リストにないオリジンには CORS のヘッダーを返さない（既定は許可なし。OWASP Top10 A01）
  const allowedOrigins = new Set(config.CORS_ALLOWED_ORIGINS);
  app.use(cors({ origin: (origin) => (allowedOrigins.has(origin) ? origin : null) }));

  app.route("/health", healthRoute(ping, logger));

  app.notFound((c) => c.json(errorBody("NOT_FOUND"), errorStatus.NOT_FOUND));

  // 未処理の例外は共通形式の 500 にする。詳細はログにだけ出す（ASVS V16、OWASP Top10 A10）
  app.onError((error, c) => {
    if (error instanceof AppError) {
      return c.json(errorBody(error.code, error.message, error.details), error.status);
    }
    if (error instanceof HTTPException && error.status < 500) {
      const code = codeFromStatus(error.status);
      return c.json(errorBody(code), errorStatus[code]);
    }
    logger.error("unhandled error", { error: serializeError(error) });
    return c.json(errorBody("INTERNAL_ERROR"), errorStatus.INTERNAL_ERROR);
  });

  return app;
}
