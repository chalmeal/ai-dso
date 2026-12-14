// Prisma Client の生成（ADR-016）。接続先は設定モジュールから受け取る（設計原則 2）。
// クエリログは、パラメータに個人情報が入りうるため出さない（OWASP Top10 A09）。
// 生の SQL が必要なときは、パラメータ化されるタグ付きテンプレート（$queryRaw）だけを使う。
// $queryRawUnsafe・$executeRawUnsafe は ESLint で禁止している（OWASP Top10 A05）。
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";
import type { DatabasePing } from "./routes/health.js";

export function createPrismaClient(databaseUrl: string) {
  const adapter = new PrismaPg({ connectionString: databaseUrl });
  // アイコンの画像（最大 1MB）は、既定では読まない。読むときは omit: { avatarImage: false } を指定する（ADR-023）
  return new PrismaClient({ adapter, omit: { user: { avatarImage: true } } });
}

export type Db = ReturnType<typeof createPrismaClient>;
/** トランザクションの中で使うクライアント */
export type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];

export function createDatabasePing(prisma: Pick<Db, "$queryRaw">): DatabasePing {
  return async () => {
    await prisma.$queryRaw`SELECT 1`;
  };
}
