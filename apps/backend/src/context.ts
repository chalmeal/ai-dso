// アプリ全体で使う依存と、Hono のリクエストごとの値の型。
import type { Config } from "./config.js";
import type { Db } from "./db.js";
import type { Logger } from "./logger.js";
import type { Mailer } from "./mail/mailer.js";
import type { RateLimiter } from "./auth/rate-limit.js";
import type { DatabasePing } from "./routes/health.js";
import type { AuthenticatedSession } from "./auth/sessions.js";

export interface AppDependencies {
  config: Config;
  logger: Logger;
  ping: DatabasePing;
  prisma: Db;
  mailer: Mailer;
  rateLimiter: RateLimiter;
  /** 現在の日時（テストで差し替える） */
  now: () => Date;
}

export interface ClientInfo {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AppEnv {
  Variables: {
    client: ClientInfo;
    auth: AuthenticatedSession;
  };
}
