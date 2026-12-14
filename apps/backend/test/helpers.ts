import { createApp } from "../src/app.js";
import { MemoryRateLimiter, type RateLimiter } from "../src/auth/rate-limit.js";
import { loadConfig, type Config } from "../src/config.js";
import type { Db } from "../src/db.js";
import { createLogger, type LogSink } from "../src/logger.js";
import type { MailMessage, Mailer } from "../src/mail/mailer.js";
import type { DatabasePing } from "../src/routes/health.js";

/** テスト用: ログを配列にためるロガー */
export function memoryLogger() {
  const lines: string[] = [];
  const sink: LogSink = { stdout: (l) => lines.push(l), stderr: (l) => lines.push(l) };
  return { logger: createLogger("debug", sink), lines };
}

/** テスト用の設定。値はすべてダミー（実在の接続先・秘密情報ではない） */
export function testConfig(overrides: Record<string, string> = {}): Config {
  return loadConfig({
    NODE_ENV: "test",
    DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://app:dummy@localhost:5432/appdb",
    APP_BASE_URL: "https://app.example",
    AUTH_SECRET: "test-secret-test-secret-test-secret-0123",
    SMTP_HOST: "smtp.invalid",
    MAIL_FROM: "noreply@app.example",
    ...overrides,
  });
}

/** テスト用: 送ったメールを配列にためる。fail を true にすると送信に失敗する */
export function memoryMailer() {
  const sent: MailMessage[] = [];
  const state = { fail: false };
  const mailer: Mailer = {
    async send(message) {
      if (state.fail) throw new Error("smtp unavailable");
      sent.push(message);
    },
  };
  return { mailer, sent, state };
}

/** テスト用: 進めたり戻したりできる時計 */
export function testClock(start = new Date("2026-12-10T00:00:00Z")) {
  let current = start.getTime();
  return {
    now: () => new Date(current),
    advance(ms: number) {
      current += ms;
    },
  };
}

/** DB を使わないテスト用: 呼ばれたら失敗する Prisma Client の代わり */
const noDb = new Proxy(
  {},
  {
    get(_target, property) {
      throw new Error(`DB is not available in this test (accessed ${String(property)})`);
    },
  },
) as Db;

export interface TestAppOptions {
  ping?: DatabasePing;
  origins?: string[];
  prisma?: Db;
  config?: Record<string, string>;
  rateLimiter?: RateLimiter;
  clock?: ReturnType<typeof testClock>;
}

export function testApp(options: TestAppOptions = {}) {
  const { logger, lines } = memoryLogger();
  const mail = memoryMailer();
  const clock = options.clock ?? testClock(new Date());
  const config = testConfig({
    CORS_ALLOWED_ORIGINS: (options.origins ?? []).join(","),
    ...options.config,
  });
  const app = createApp({
    config,
    logger,
    ping: options.ping ?? (async () => {}),
    prisma: options.prisma ?? noDb,
    mailer: mail.mailer,
    rateLimiter: options.rateLimiter ?? new MemoryRateLimiter(() => clock.now().getTime()),
    now: clock.now,
  });
  return { app, lines, mail, clock, config };
}
