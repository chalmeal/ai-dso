// エントリーポイント。設定を検証してから起動し、SIGTERM・SIGINT で正常終了する。
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { MemoryRateLimiter } from "./auth/rate-limit.js";
import { ConfigError, loadConfig } from "./config.js";
import { createDatabasePing, createPrismaClient } from "./db.js";
import { createLogger, serializeError } from "./logger.js";
import { createSmtpMailer } from "./mail/mailer.js";

function main() {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    // 設定が不正なら起動しない（fail fast）。値は出さず、項目名と理由だけを出す
    const bootLogger = createLogger("error");
    bootLogger.error("invalid configuration", {
      issues: error instanceof ConfigError ? error.issues : [],
      error: error instanceof ConfigError ? undefined : serializeError(error),
    });
    process.exit(1);
  }

  const logger = createLogger(config.LOG_LEVEL);
  if (!config.MFA_REQUIRED) {
    // ASVS 6.3.3（L2）を満たさなくなるため、先に base-sec を変更していることが前提（ADR-019）
    logger.warn("MFA is optional (MFA_REQUIRED=false)");
  }
  const prisma = createPrismaClient(config.DATABASE_URL);
  const app = createApp({
    config,
    logger,
    ping: createDatabasePing(prisma),
    prisma,
    mailer: createSmtpMailer(config),
    rateLimiter: new MemoryRateLimiter(),
    now: () => new Date(),
  });

  const server = serve({ fetch: app.fetch, port: config.PORT }, (info) => {
    logger.info("server started", { port: info.port, env: config.NODE_ENV });
  });

  const shutdown = (signal: string) => {
    logger.info("shutting down", { signal });
    server.close(() => {
      prisma
        .$disconnect()
        .catch((error: unknown) =>
          logger.error("failed to disconnect", { error: serializeError(error) }),
        )
        .finally(() => process.exit(0));
    });
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main();
