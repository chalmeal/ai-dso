// Prisma Client の生成（ADR-016）。接続先は設定モジュールから受け取る（設計原則 2）。
// クエリログは、パラメータに個人情報が入りうるため出さない（OWASP Top10 A09）。
// 生の SQL が必要なときは、パラメータ化されるタグ付きテンプレート（$queryRaw）だけを使う。
// $queryRawUnsafe・$executeRawUnsafe は ESLint で禁止している（OWASP Top10 A05）。
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";
import type { DatabasePing } from "./routes/health.js";

export function createPrismaClient(databaseUrl: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString: databaseUrl });
  return new PrismaClient({ adapter });
}

export function createDatabasePing(prisma: PrismaClient): DatabasePing {
  return async () => {
    await prisma.$queryRaw`SELECT 1`;
  };
}
