import { createApp } from "../src/app.js";
import type { DatabasePing } from "../src/routes/health.js";
import { createLogger, type LogSink } from "../src/logger.js";

/** テスト用: ログを配列にためるロガー */
export function memoryLogger() {
  const lines: string[] = [];
  const sink: LogSink = { stdout: (l) => lines.push(l), stderr: (l) => lines.push(l) };
  return { logger: createLogger("debug", sink), lines };
}

export function testApp(options: { ping?: DatabasePing; origins?: string[] } = {}) {
  const { logger, lines } = memoryLogger();
  const app = createApp({
    config: { CORS_ALLOWED_ORIGINS: options.origins ?? [] },
    logger,
    ping: options.ping ?? (async () => {}),
  });
  return { app, lines };
}
