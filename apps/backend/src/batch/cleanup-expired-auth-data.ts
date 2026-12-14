// 期限切れの認証データの削除のバッチ（docs/spec/batch/cleanup-expired-auth-data.md）。
// 使い方: pnpm --filter backend batch:cleanup（本番は node dist/batch/cleanup-expired-auth-data.js）
// 二重起動は、PostgreSQL のアドバイザリーロックで防ぐ。ロックは専用のトランザクションで取り
// （pg_try_advisory_xact_lock）、処理が終わるまでそのトランザクションを開いておく。
// トランザクションが終わればロックは必ず外れるため、外し忘れがない。
// 削除は別の接続で 1,000 件ずつ行い、そのたびにコミットする。
import { pathToFileURL } from "node:url";
import { days, minutes } from "../auth/constants.js";
import { ConfigError, loadConfig } from "../config.js";
import { createPrismaClient, type Db } from "../db.js";
import { finishEvent, startEvent } from "../events/event-log.js";
import { createLogger, serializeError, type Logger } from "../logger.js";

export const BATCH_NAME = "cleanup-expired-auth-data";
/** アドバイザリーロックのキー（このバッチだけが使う値） */
export const LOCK_KEY = 7_120_001n;
const RETENTION_DAYS = 7;
const BATCH_SIZE = 1000;
const TIMEOUT_MS = minutes(10);

export const MESSAGES = {
  locked: "ほかのプロセスが実行中のため、処理しませんでした",
  timeout: "10 分を超えたため、処理を止めました",
  failed: "期限切れの認証データの削除に失敗しました",
} as const;

class LockNotAcquired extends Error {}
class BatchTimeout extends Error {}

export interface CleanupCounts {
  sessions: number;
  mfaChallenges: number;
  authTokens: number;
}

export interface CleanupOptions {
  prisma: Db;
  logger: Logger;
  now: () => Date;
  batchSize?: number;
  timeoutMs?: number;
}

/** バッチを実行する。成功なら true、失敗なら false（イベントログに結果を記録する） */
export async function runCleanup(options: CleanupOptions): Promise<boolean> {
  const { prisma, logger, now } = options;
  const batchSize = options.batchSize ?? BATCH_SIZE;
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  const startedAt = now();
  const deadline = startedAt.getTime() + timeoutMs;
  logger.info("batch started", { name: BATCH_NAME });

  const eventId = await startEvent(prisma, "batch", BATCH_NAME, startedAt);
  const cutoff = new Date(startedAt.getTime() - days(RETENTION_DAYS));
  const counts: CleanupCounts = { sessions: 0, mfaChallenges: 0, authTokens: 0 };

  /** 条件に当てはまる行を、なくなるまで batchSize 件ずつ削除する（1 回ごとにコミットされる） */
  const deleteAll = async (remove: () => Promise<number>): Promise<number> => {
    let total = 0;
    for (;;) {
      if (now().getTime() > deadline) throw new BatchTimeout();
      const deleted = await remove();
      total += deleted;
      if (deleted < batchSize) return total;
    }
  };

  try {
    await prisma.$transaction(
      async (lockTx) => {
        const [row] = await lockTx.$queryRaw<{ locked: boolean }[]>`
          SELECT pg_try_advisory_xact_lock(${LOCK_KEY}) AS locked`;
        if (!row?.locked) throw new LockNotAcquired();

        counts.mfaChallenges = await deleteAll(
          () => prisma.$executeRaw`
            DELETE FROM mfa_challenges WHERE id IN (
              SELECT id FROM mfa_challenges WHERE expires_at < ${cutoff} LIMIT ${batchSize})`,
        );
        counts.authTokens = await deleteAll(
          () => prisma.$executeRaw`
            DELETE FROM auth_tokens WHERE id IN (
              SELECT id FROM auth_tokens
              WHERE expires_at < ${cutoff} OR used_at < ${cutoff} OR deleted_at < ${cutoff}
              LIMIT ${batchSize})`,
        );
        counts.sessions = await deleteAll(
          () => prisma.$executeRaw`
            DELETE FROM sessions WHERE id IN (
              SELECT id FROM sessions WHERE expires_at < ${cutoff} OR deleted_at < ${cutoff}
              LIMIT ${batchSize})`,
        );
      },
      // ロックを持つトランザクションは、タイムアウトまで開いておけるようにする
      { maxWait: minutes(1), timeout: timeoutMs + minutes(1) },
    );
  } catch (error) {
    const message =
      error instanceof LockNotAcquired
        ? MESSAGES.locked
        : error instanceof BatchTimeout
          ? MESSAGES.timeout
          : MESSAGES.failed;
    // 例外の詳細はアプリのログにだけ出す。途中までの件数も残す
    logger.error("batch failed", { name: BATCH_NAME, counts, error: serializeError(error) });
    await finishEvent(prisma, eventId, { status: "failed", message, detail: { ...counts } }, now());
    return false;
  }

  await finishEvent(
    prisma,
    eventId,
    {
      status: "succeeded",
      message: `セッション ${counts.sessions} 件、確認コード ${counts.mfaChallenges} 件、トークン ${counts.authTokens} 件を削除しました`,
      detail: { ...counts },
    },
    now(),
  );
  logger.info("batch finished", { name: BATCH_NAME, counts });
  return true;
}

async function main() {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    createLogger("error").error("invalid configuration", {
      issues: error instanceof ConfigError ? error.issues : [],
    });
    process.exit(1);
  }
  const logger = createLogger(config.LOG_LEVEL);
  const prisma = createPrismaClient(config.DATABASE_URL);
  let ok = false;
  try {
    ok = await runCleanup({ prisma, logger, now: () => new Date() });
  } catch (error) {
    // イベントログに記録できなかったときなど
    logger.error("batch failed", { name: BATCH_NAME, error: serializeError(error) });
  } finally {
    await prisma.$disconnect();
  }
  process.exit(ok ? 0 : 1);
}

// コマンドとして実行したときだけ動かす（テストからは runCleanup を呼ぶ）
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
