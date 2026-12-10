// 最初の管理者を招待する CLI（docs/spec/feature/user-management.md、ADR-020）。
// 使い方: pnpm --filter backend user:invite-admin --email <メールアドレス> --name <ユーザー名>
// 画面から最初の管理者を作る仕組みは作らない（誰でも管理者になれる入り口を作らないため）。
// トークンは表示しない。招待メールのリンクからだけパスワードを設定できる。
import { parseArgs } from "node:util";
import { z } from "zod";
import { recordAudit } from "../audit/audit-log.js";
import { generateUserId } from "../auth/crypto.js";
import { ConfigError, loadConfig } from "../config.js";
import { createPrismaClient } from "../db.js";
import { createSmtpMailer } from "../mail/mailer.js";
import { buildInvitationMail, issueInvitationToken } from "../users/invitations.js";

const argsSchema = z.object({
  email: z.email().max(254),
  name: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .refine((value) => !/\p{Cc}/u.test(value)),
});

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

async function main() {
  const { values } = parseArgs({
    options: { email: { type: "string" }, name: { type: "string" } },
    strict: true,
  });
  const parsed = argsSchema.safeParse(values);
  if (!parsed.success) {
    fail("使い方: user:invite-admin --email <メールアドレス> --name <ユーザー名（1〜50 文字）>");
  }
  const email = parsed.data.email.toLowerCase();
  const { name } = parsed.data;

  let config;
  try {
    config = loadConfig();
  } catch (error) {
    fail(error instanceof ConfigError ? error.message : "設定を読み込めませんでした");
  }

  const prisma = createPrismaClient(config.DATABASE_URL);
  try {
    const exists = await prisma.user.findFirst({ where: { email, deletedAt: null } });
    if (exists) fail("このメールアドレスのユーザーはすでにいます");

    const now = new Date();
    const { user, token } = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          userId: generateUserId(),
          email,
          name,
          role: "admin",
          status: "invited",
          createdAt: now,
        },
      });
      const issued = await issueInvitationToken(tx, created.id, now);
      await recordAudit(tx, {
        actorUserId: null,
        action: "user_creation",
        result: "success",
        target: { type: "user", id: created.userId },
        ipAddress: null,
        userAgent: null,
        detail: { role: "admin", via: "cli" },
      });
      return { user: created, token: issued.token };
    });

    try {
      await createSmtpMailer(config).send(buildInvitationMail(config.APP_BASE_URL, user, token));
    } catch {
      fail(
        "ユーザーは登録しましたが、招待メールを送れませんでした。メールの設定を確かめてください（招待の再送は管理者設定の画面から行えます）",
      );
    }
    process.stdout.write(`招待メールを送りました（ユーザー ID: ${user.userId}）\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(() => fail("招待に失敗しました"));
