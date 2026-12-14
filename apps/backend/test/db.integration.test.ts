// DB を実際に使う結合テスト。DATABASE_URL がない環境（devcontainer の外など）では実行しない。
import { afterAll, describe, expect, it } from "vitest";
import { createDatabasePing, createPrismaClient } from "../src/db.js";

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)("PostgreSQL（結合テスト）", () => {
  const prisma = createPrismaClient(databaseUrl ?? "");

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("アプリ用のユーザーで接続できる", async () => {
    await expect(createDatabasePing(prisma)()).resolves.toBeUndefined();
  });

  it("アプリ用のユーザーはテーブルを作れない（ADR-017）", async () => {
    await expect(
      prisma.$executeRaw`CREATE TABLE integration_test_should_fail (id int)`,
    ).rejects.toThrow(/permission denied/i);
  });
});
