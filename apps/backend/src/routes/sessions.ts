// POST /sessions（ログイン）・DELETE /sessions/current（ログアウト）
// 設計書: docs/spec/api/auth/create-session.md、docs/spec/api/auth/delete-current-session.md
import { Hono } from "hono";
import { z } from "zod";
import type { AppDependencies, AppEnv } from "../context.js";
import { AppError } from "../errors.js";
import { serializeError } from "../logger.js";
import { recordAudit } from "../audit/audit-log.js";
import {
  LOGIN_LOCK_MINUTES,
  LOGIN_LOCK_THRESHOLD,
  MFA_CODE_TTL_MINUTES,
  minutes,
} from "../auth/constants.js";
import { createLoginChallenge, maskEmail } from "../auth/mfa.js";
import { verifyDummyPassword, verifyPassword } from "../auth/password.js";
import { completeLogin, revokeSession } from "../auth/sessions.js";
import { mfaCodeMail } from "../mail/templates.js";
import { requireSession } from "../middleware/auth.js";
import { jsonBody } from "../validation.js";
import { enforceRateLimit } from "./guards.js";

const loginSchema = z.object({
  // 形式は確かめない（形式の違いでアカウントの有無を推測させないため）
  email: z.string().min(1).max(254),
  password: z.string().min(1).max(128),
});

export function sessionsRoute(deps: AppDependencies) {
  const { prisma, config, logger, mailer } = deps;
  const route = new Hono<AppEnv>();

  route.post("/", async (c, next) => {
    enforceRateLimit(deps, c, "login");
    await next();
  });

  route.post("/", jsonBody(loginSchema), async (c) => {
    const { email, password } = c.req.valid("json");
    const client = c.get("client");
    const now = deps.now();
    const user = await prisma.user.findFirst({
      where: { email: email.trim().toLowerCase(), deletedAt: null },
    });

    // 失敗はどの理由でも同じ 401 にする（アカウントの有無を明かさない）
    const fail = async (actorUserId: bigint | null, detail: Record<string, unknown>) => {
      try {
        await recordAudit(prisma, {
          actorUserId,
          action: "login",
          result: "failure",
          ...client,
          detail,
        });
      } catch (error) {
        // 操作そのものは DB を変えないため、記録の失敗はログに出して続ける（docs/spec/feature/logs.md）
        logger.error("failed to record audit log", { error: serializeError(error) });
      }
      throw new AppError("UNAUTHENTICATED", {
        message: "メールアドレスまたはパスワードが正しくありません",
      });
    };

    if (!user) {
      await verifyDummyPassword(password);
      return fail(null, { reason: "invalid_credentials" });
    }

    // パスワードは状態にかかわらず検証し、処理時間をそろえる
    const passwordOk = user.passwordHash
      ? await verifyPassword(user.passwordHash, password)
      : await verifyDummyPassword(password);
    const locked = user.lockedUntil !== null && user.lockedUntil.getTime() > now.getTime();

    if (locked) return fail(user.id, { reason: "locked" });
    if (!passwordOk) {
      const count = user.failedLoginCount + 1;
      const lock = count >= LOGIN_LOCK_THRESHOLD;
      const lockedUntil = lock ? new Date(now.getTime() + minutes(LOGIN_LOCK_MINUTES)) : null;
      await prisma.user.update({
        where: { id: user.id },
        // ロックしたら回数を 0 に戻す（解除後にまた 10 回で数える）
        data: lock ? { failedLoginCount: 0, lockedUntil } : { failedLoginCount: count },
      });
      return fail(user.id, {
        reason: "invalid_credentials",
        ...(lockedUntil ? { lockedUntil: lockedUntil.toISOString() } : {}),
      });
    }
    if (user.status !== "active") return fail(user.id, { reason: "inactive" });

    if (user.failedLoginCount !== 0 || user.lockedUntil !== null) {
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
    }

    const mfaRequired = config.MFA_REQUIRED || user.isMfaEnabled;
    if (mfaRequired) {
      const challenge = await prisma.$transaction((tx) =>
        createLoginChallenge(tx, user.id, now, config.AUTH_SECRET),
      );
      try {
        await mailer.send(mfaCodeMail(user.email, challenge.code, MFA_CODE_TTL_MINUTES));
      } catch (error) {
        logger.error("failed to send mfa code mail", { error: serializeError(error) });
        throw new AppError("INTERNAL_ERROR");
      }
      await recordAudit(prisma, {
        actorUserId: user.id,
        action: "login",
        result: "success",
        ...client,
        detail: { mfaRequired: true },
      });
      return c.json(
        {
          mfaRequired: true,
          challengeToken: challenge.challengeToken,
          challengeExpiresAt: challenge.expiresAt.toISOString(),
          maskedEmail: maskEmail(user.email),
        },
        200,
      );
    }

    const session = await prisma.$transaction(async (tx) => {
      const issued = await completeLogin(
        tx,
        user,
        client,
        now,
        config.SESSION_ABSOLUTE_TIMEOUT_HOURS,
      );
      await recordAudit(tx, {
        actorUserId: user.id,
        action: "login",
        result: "success",
        ...client,
        detail: { mfaRequired: false },
      });
      return issued;
    });
    return c.json(
      {
        mfaRequired: false,
        sessionToken: session.token,
        sessionExpiresAt: session.expiresAt.toISOString(),
      },
      200,
    );
  });

  route.delete("/current", requireSession(deps), async (c) => {
    const auth = c.get("auth");
    const now = deps.now();
    await prisma.$transaction(async (tx) => {
      await revokeSession(tx, auth.sessionId, now);
      await recordAudit(tx, {
        actorUserId: auth.user.id,
        action: "logout",
        result: "success",
        ...c.get("client"),
      });
    });
    return c.body(null, 204);
  });

  return route;
}
