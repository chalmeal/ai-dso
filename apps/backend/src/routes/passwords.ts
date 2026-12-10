// POST /password-reset-requests（再発行の申請）・POST /password-resets（パスワード再設定）・
// POST /invitation-acceptances（招待の受諾と初回パスワード設定）
// 設計書: docs/spec/api/auth/create-password-reset-request.md、create-password-reset.md、create-invitation-acceptance.md
import { Hono } from "hono";
import { z } from "zod";
import type { AppDependencies, AppEnv, ClientInfo } from "../context.js";
import { AppError } from "../errors.js";
import { serializeError } from "../logger.js";
import { recordAudit, type AuditAction } from "../audit/audit-log.js";
import {
  hours,
  minutes,
  PASSWORD_RESET_MAX_PER_HOUR,
  PASSWORD_RESET_TTL_MINUTES,
} from "../auth/constants.js";
import { generateToken, hashToken } from "../auth/crypto.js";
import { checkPasswordPolicy, hashPassword } from "../auth/password.js";
import { revokeUserSessions } from "../auth/sessions.js";
import { passwordResetMail } from "../mail/templates.js";
import { jsonBody, validationError } from "../validation.js";
import { enforceRateLimit } from "./guards.js";

const resetRequestSchema = z.object({
  email: z.email().max(254),
});

// パスワードの方針（長さなど）はトークンを確かめたあとに確かめる（TOKEN_INVALID を優先する）。
// ここでは型と、ハッシュの計算で負荷をかけられないための上限だけを確かめる
const passwordField = z.string().min(1).max(1024);

const resetSchema = z.object({
  token: z.string().min(1).max(128),
  newPassword: passwordField,
});

const acceptanceSchema = z.object({
  token: z.string().min(1).max(128),
  // 招待されたユーザーのメールアドレスと照合する（リンクを知っているだけでは設定できないようにする）
  email: z.string().trim().max(254).pipe(z.email()),
  password: passwordField,
});

export function passwordResetRequestsRoute(deps: AppDependencies) {
  const { prisma, config, logger, mailer } = deps;
  const route = new Hono<AppEnv>();

  route.post("/", async (c, next) => {
    enforceRateLimit(deps, c, "passwordResetRequest");
    await next();
  });

  route.post("/", jsonBody(resetRequestSchema), async (c) => {
    const email = c.req.valid("json").email.trim().toLowerCase();
    const client = c.get("client");
    const now = deps.now();

    const user = await prisma.user.findFirst({ where: { email, deletedAt: null } });
    let skipReason: string | undefined;
    if (!user) skipReason = "user_not_found";
    else if (user.status !== "active") skipReason = "inactive";
    else {
      const recent = await prisma.authToken.count({
        where: {
          userId: user.id,
          purpose: "password_reset",
          createdAt: { gt: new Date(now.getTime() - hours(1)) },
        },
      });
      if (recent >= PASSWORD_RESET_MAX_PER_HOUR) skipReason = "rate_limited";
    }

    let mail: { to: string; url: string } | undefined;
    await prisma.$transaction(async (tx) => {
      if (user && skipReason === undefined) {
        await tx.authToken.updateMany({
          where: { userId: user.id, purpose: "password_reset", usedAt: null, deletedAt: null },
          data: { deletedAt: now },
        });
        const token = generateToken();
        await tx.authToken.create({
          data: {
            userId: user.id,
            purpose: "password_reset",
            tokenHash: hashToken(token),
            expiresAt: new Date(now.getTime() + minutes(PASSWORD_RESET_TTL_MINUTES)),
            createdAt: now,
          },
        });
        mail = {
          to: user.email,
          url: `${config.APP_BASE_URL}/password/reset#token=${encodeURIComponent(token)}`,
        };
      }
      await recordAudit(tx, {
        actorUserId: user?.id ?? null,
        action: "password_reset_request",
        result: "success",
        ...client,
        ...(skipReason !== undefined ? { detail: { reason: skipReason } } : {}),
      });
    });

    // 処理時間で登録の有無が分からないよう、メールの送信は応答と切り離す
    if (mail) {
      const { to, url } = mail;
      void mailer
        .send(passwordResetMail(to, url, PASSWORD_RESET_TTL_MINUTES))
        .catch((error: unknown) =>
          logger.error("failed to send password reset mail", { error: serializeError(error) }),
        );
    }
    return c.json({}, 202);
  });

  return route;
}

interface TokenUseOptions {
  purpose: "password_reset" | "invitation";
  action: Extract<AuditAction, "password_reset" | "invitation_acceptance">;
  requiredStatus: "active" | "invited";
  passwordField: "newPassword" | "password";
  /** 指定したら、トークンのユーザーのメールアドレスと照合する（大文字・小文字と前後の空白は区別しない） */
  expectedEmail?: string;
}

/** 招待・再発行のトークンを使ってパスワードを設定する共通の処理 */
async function useTokenToSetPassword(
  deps: AppDependencies,
  client: ClientInfo,
  token: string,
  password: string,
  options: TokenUseOptions,
) {
  const { prisma } = deps;
  const now = deps.now();
  const record = await prisma.authToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  const usable =
    record !== null &&
    record.purpose === options.purpose &&
    record.usedAt === null &&
    record.deletedAt === null &&
    record.expiresAt.getTime() > now.getTime() &&
    record.user.deletedAt === null &&
    record.user.status === options.requiredStatus;

  if (!usable) {
    await recordAudit(prisma, {
      actorUserId: record?.userId ?? null,
      action: options.action,
      result: "failure",
      ...client,
      detail: { reason: "token_invalid" },
    });
    throw new AppError("TOKEN_INVALID");
  }

  const { user } = record;
  if (
    options.expectedEmail !== undefined &&
    options.expectedEmail.trim().toLowerCase() !== user.email.toLowerCase()
  ) {
    // 入力されたメールアドレスは記録しない。トークンは使用済みにしない（入力し直せる）
    await recordAudit(prisma, {
      actorUserId: user.id,
      action: options.action,
      result: "failure",
      ...client,
      detail: { reason: "email_mismatch" },
    });
    throw validationError([{ field: "email", reason: "email_mismatch" }]);
  }
  const violations = checkPasswordPolicy(password, { email: user.email, name: user.name });
  if (violations.length > 0) {
    throw validationError(violations.map((reason) => ({ field: options.passwordField, reason })));
  }
  const passwordHash = await hashPassword(password);

  await prisma.$transaction(async (tx) => {
    // 同じトークンを 2 回使えないよう、未使用のときだけ使用済みにする
    const used = await tx.authToken.updateMany({
      where: { id: record.id, usedAt: null, deletedAt: null },
      data: { usedAt: now },
    });
    if (used.count !== 1) throw new AppError("TOKEN_INVALID");
    await tx.authToken.updateMany({
      where: { userId: user.id, usedAt: null, deletedAt: null },
      data: { deletedAt: now },
    });
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordChangedAt: now,
        failedLoginCount: 0,
        lockedUntil: null,
        ...(options.purpose === "invitation" ? { status: "active" } : {}),
      },
    });
    if (options.purpose === "password_reset") {
      await revokeUserSessions(tx, user.id, now);
    }
    await recordAudit(tx, {
      actorUserId: user.id,
      action: options.action,
      result: "success",
      ...client,
    });
  });
}

export function passwordResetsRoute(deps: AppDependencies) {
  const route = new Hono<AppEnv>();
  route.post("/", async (c, next) => {
    enforceRateLimit(deps, c, "tokenUse");
    await next();
  });
  route.post("/", jsonBody(resetSchema), async (c) => {
    const { token, newPassword } = c.req.valid("json");
    await useTokenToSetPassword(deps, c.get("client"), token, newPassword, {
      purpose: "password_reset",
      action: "password_reset",
      requiredStatus: "active",
      passwordField: "newPassword",
    });
    return c.json({}, 200);
  });
  return route;
}

export function invitationAcceptancesRoute(deps: AppDependencies) {
  const route = new Hono<AppEnv>();
  route.post("/", async (c, next) => {
    enforceRateLimit(deps, c, "tokenUse");
    await next();
  });
  route.post("/", jsonBody(acceptanceSchema), async (c) => {
    const { token, email, password } = c.req.valid("json");
    await useTokenToSetPassword(deps, c.get("client"), token, password, {
      purpose: "invitation",
      action: "invitation_acceptance",
      requiredStatus: "invited",
      passwordField: "password",
      expectedEmail: email,
    });
    return c.json({}, 200);
  });
  return route;
}
