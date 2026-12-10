// Prisma CLI の設定。マイグレーションはマイグレーション用の DB ユーザー（migrator）で行う（ADR-017）。
// prisma generate は DB に接続しないため、MIGRATION_DATABASE_URL がなくても動くようにしている。
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // eslint-disable-next-line no-restricted-properties -- Prisma CLI の設定はアプリの設定モジュールの外で読む
    url: process.env.MIGRATION_DATABASE_URL ?? "",
  },
});
