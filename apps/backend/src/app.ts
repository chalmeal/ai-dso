// Hono アプリの組み立て。起動処理（index.ts）と分け、テストから app.request() で呼べるようにする。
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import type { AppDependencies, AppEnv } from "./context.js";
import { AppError, codeFromStatus, errorBody, errorStatus } from "./errors.js";
import { serializeError } from "./logger.js";
import { clientInfo } from "./middleware/client-info.js";
import { requestLogger } from "./middleware/request-logger.js";
import { auditLogsRoute } from "./routes/audit-logs.js";
import { eventLogsRoute } from "./routes/event-logs.js";
import { healthRoute } from "./routes/health.js";
import { meRoute } from "./routes/me.js";
import { mfaCodesRoute, mfaVerificationsRoute } from "./routes/mfa.js";
import {
  invitationAcceptancesRoute,
  passwordResetRequestsRoute,
  passwordResetsRoute,
} from "./routes/passwords.js";
import { publicSettingsRoute } from "./routes/public-settings.js";
import { sessionsRoute } from "./routes/sessions.js";
import { userImportsRoute, userImportValidationsRoute } from "./routes/user-imports.js";
import { usersRoute } from "./routes/users.js";

/** JSON のボディの上限（アイコンのアップロードは、そのルートで別に上限を決める） */
const JSON_BODY_LIMIT_BYTES = 64 * 1024;

/** 共通の上限の対象にしないリクエスト（ルートで別の上限を決めているもの） */
const ownBodyLimit = (method: string, path: string) => method === "PUT" && path === "/me/avatar";

export function createApp(deps: AppDependencies) {
  const { config, logger } = deps;
  const app = new Hono<AppEnv>();

  app.use(requestLogger(logger));
  // 応答は既定でキャッシュさせない。キャッシュさせる応答は、そのルートで Cache-Control を明示する
  // （base-sec BS-WEB-05、ASVS V14。エラー・404 の応答も対象）
  app.use(async (c, next) => {
    await next();
    if (!c.res.headers.has("Cache-Control")) c.res.headers.set("Cache-Control", "no-store");
  });
  app.use(secureHeaders());
  // 許可リストにないオリジンには CORS のヘッダーを返さない（既定は許可なし。OWASP Top10 A01）
  const allowedOrigins = new Set(config.CORS_ALLOWED_ORIGINS);
  app.use(cors({ origin: (origin) => (allowedOrigins.has(origin) ? origin : null) }));
  app.use(clientInfo(config.TRUST_CLIENT_IP_HEADER));
  const jsonBodyLimit = bodyLimit({
    maxSize: JSON_BODY_LIMIT_BYTES,
    onError: () => {
      throw new AppError("PAYLOAD_TOO_LARGE");
    },
  });
  app.use((c, next) => (ownBodyLimit(c.req.method, c.req.path) ? next() : jsonBodyLimit(c, next)));

  app.route("/health", healthRoute(deps.ping, logger));
  app.route("/public-settings", publicSettingsRoute(deps));
  app.route("/sessions", sessionsRoute(deps));
  app.route("/mfa-verifications", mfaVerificationsRoute(deps));
  app.route("/mfa-codes", mfaCodesRoute(deps));
  app.route("/password-reset-requests", passwordResetRequestsRoute(deps));
  app.route("/password-resets", passwordResetsRoute(deps));
  app.route("/invitation-acceptances", invitationAcceptancesRoute(deps));
  app.route("/me", meRoute(deps));
  app.route("/users", usersRoute(deps));
  app.route("/user-import-validations", userImportValidationsRoute(deps));
  app.route("/user-imports", userImportsRoute(deps));
  app.route("/audit-logs", auditLogsRoute(deps));
  app.route("/event-logs", eventLogsRoute(deps));

  app.notFound((c) => c.json(errorBody("NOT_FOUND"), errorStatus.NOT_FOUND));

  // 未処理の例外は共通形式の 500 にする。詳細はログにだけ出す（ASVS V16、OWASP Top10 A10）
  app.onError((error, c) => {
    if (error instanceof AppError) {
      for (const [name, value] of Object.entries(error.headers)) c.header(name, value);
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
