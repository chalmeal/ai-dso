// 本人の情報と設定の API。本人のデータだけを対象にし、ユーザー ID は受け取らない（ASVS V8）。
// 設計書: docs/spec/api/me/（get-me・update-me・update-my-avatar・delete-my-avatar・
// update-my-password・create-my-mfa-code・update-my-mfa）
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { AppDependencies, AppEnv } from "../context.js";
import { AppError, rateLimited } from "../errors.js";
import { serializeError } from "../logger.js";
import { recordAudit, type AuditAction } from "../audit/audit-log.js";
import {
  MFA_CHALLENGE_TTL_MINUTES,
  MFA_CODE_TTL_MINUTES,
  MFA_MAX_FAILED_ATTEMPTS,
  MFA_MAX_RESENDS,
  MFA_RESEND_INTERVAL_SECONDS,
  minutes,
} from "../auth/constants.js";
import { generateCode, hmacCode } from "../auth/crypto.js";
import { codeExpiry, isCodeValid } from "../auth/mfa.js";
import { checkPasswordPolicy, hashPassword, verifyPassword } from "../auth/password.js";
import { revokeUserSessions, type AuthenticatedSession } from "../auth/sessions.js";
import { mfaCodeMail } from "../mail/templates.js";
import { requireSession } from "../middleware/auth.js";
import { AVATAR_MAX_BYTES, detectAvatarType } from "../users/avatar.js";
import { jsonBody, validationError } from "../validation.js";
import { enforceRateLimit } from "./guards.js";

/** GET /me・PATCH /me などで返す本人の情報。パスワードハッシュ・内部の id は含めない */
export function meResponse(auth: AuthenticatedSession, mfaRequired: boolean) {
  const { user } = auth;
  const hasAvatar = user.avatarContentType !== null;
  return {
    id: user.userId,
    name: user.name,
    email: user.email,
    role: user.role,
    isMfaEnabled: user.isMfaEnabled,
    mfaRequired,
    hasAvatar,
    avatarUpdatedAt: hasAvatar ? user.updatedAt.toISOString() : null,
    previousLoginAt: auth.previousLoginAt?.toISOString() ?? null,
    passwordChangedAt: user.passwordChangedAt?.toISOString() ?? null,
  };
}

/** アイコンのアップロードのボディの上限（画像の 1MB と、multipart の区切りの分） */
export const AVATAR_BODY_LIMIT_BYTES = AVATAR_MAX_BYTES + 16 * 1024;

const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .refine((value) => !/\p{Cc}/u.test(value), { message: "control_character" });

// name 以外の項目（メールアドレス・ロールなど）は受け付けない
const updateMeSchema = z.strictObject({ name: nameSchema });

const updatePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  // 方針（長さなど）は現在のパスワードを確かめたあとに確かめる（CURRENT_PASSWORD_INCORRECT を優先する）
  newPassword: z.string().min(1).max(1024),
});

const updateMfaSchema = z.discriminatedUnion("enabled", [
  z.strictObject({ enabled: z.literal(true), code: z.string().regex(/^[0-9]{6}$/) }),
  z.strictObject({ enabled: z.literal(false), currentPassword: z.string().min(1).max(128) }),
]);

export function meRoute(deps: AppDependencies) {
  const { prisma, config, logger, mailer } = deps;
  const route = new Hono<AppEnv>();
  route.use(requireSession(deps));

  /** 更新したユーザーで、本人の情報を返す */
  const respondWithUser = async (c: Context<AppEnv>) => {
    const auth = c.get("auth");
    const user = await prisma.user.findUniqueOrThrow({ where: { id: auth.user.id } });
    return c.json(meResponse({ ...auth, user }, config.MFA_REQUIRED), 200);
  };

  /**
   * 現在のパスワードを確かめる（パスワードの変更・MFA の無効化）。
   * 誤りはユーザーごとに数え、上限を超えたら 429。誤ったときは監査ログに失敗を記録する。
   */
  const verifyCurrentPassword = async (
    c: Context<AppEnv>,
    password: string,
    action: Extract<AuditAction, "password_change" | "mfa_disable">,
  ) => {
    const auth = c.get("auth");
    const key = auth.user.id.toString();
    const limit = deps.rateLimiter.check("currentPassword", key);
    if (!limit.allowed) throw rateLimited(limit.retryAfterSeconds);
    const ok = auth.user.passwordHash
      ? await verifyPassword(auth.user.passwordHash, password)
      : false;
    if (!ok) {
      deps.rateLimiter.hit("currentPassword", key);
      await recordAudit(prisma, {
        actorUserId: auth.user.id,
        action,
        result: "failure",
        ...c.get("client"),
        detail: { reason: "current_password_incorrect" },
      });
      throw new AppError("CURRENT_PASSWORD_INCORRECT");
    }
  };

  route.get("/", (c) => c.json(meResponse(c.get("auth"), config.MFA_REQUIRED), 200));

  route.patch("/", jsonBody(updateMeSchema), async (c) => {
    const auth = c.get("auth");
    const { name } = c.req.valid("json");
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: auth.user.id }, data: { name } });
      await recordAudit(tx, {
        actorUserId: auth.user.id,
        action: "profile_update",
        result: "success",
        target: { type: "user", id: auth.user.userId },
        ...c.get("client"),
      });
    });
    return respondWithUser(c);
  });

  route.put(
    "/avatar",
    bodyLimit({
      maxSize: AVATAR_BODY_LIMIT_BYTES,
      onError: () => {
        throw new AppError("PAYLOAD_TOO_LARGE");
      },
    }),
    async (c) => {
      const auth = c.get("auth");
      let body: Record<string, unknown>;
      try {
        body = await c.req.parseBody();
      } catch {
        throw validationError([{ field: "file", reason: "required" }]);
      }
      const file = body.file;
      if (!(file instanceof File)) throw validationError([{ field: "file", reason: "required" }]);
      if (file.size === 0) throw validationError([{ field: "file", reason: "empty" }]);
      if (file.size > AVATAR_MAX_BYTES) throw new AppError("PAYLOAD_TOO_LARGE");
      const bytes = new Uint8Array(await file.arrayBuffer());
      // ファイル名・Content-Type は使わず、先頭のバイトで判定する
      const contentType = detectAvatarType(bytes);
      if (!contentType) throw validationError([{ field: "file", reason: "unsupported_type" }]);

      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: auth.user.id },
          data: { avatarImage: bytes, avatarContentType: contentType },
        });
        await recordAudit(tx, {
          actorUserId: auth.user.id,
          action: "avatar_update",
          result: "success",
          target: { type: "user", id: auth.user.userId },
          ...c.get("client"),
        });
        return user;
      });
      return c.json({ hasAvatar: true, avatarUpdatedAt: updated.updatedAt.toISOString() }, 200);
    },
  );

  route.delete("/avatar", async (c) => {
    const auth = c.get("auth");
    if (auth.user.avatarContentType === null) return c.body(null, 204);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: auth.user.id },
        data: { avatarImage: null, avatarContentType: null },
      });
      await recordAudit(tx, {
        actorUserId: auth.user.id,
        action: "avatar_deletion",
        result: "success",
        target: { type: "user", id: auth.user.userId },
        ...c.get("client"),
      });
    });
    return c.body(null, 204);
  });

  route.put("/password", jsonBody(updatePasswordSchema), async (c) => {
    const auth = c.get("auth");
    const { currentPassword, newPassword } = c.req.valid("json");
    await verifyCurrentPassword(c, currentPassword, "password_change");

    const violations: string[] = checkPasswordPolicy(newPassword, {
      email: auth.user.email,
      name: auth.user.name,
    });
    if (newPassword === currentPassword) violations.push("same_as_current");
    if (violations.length > 0) {
      throw validationError(violations.map((reason) => ({ field: "newPassword", reason })));
    }

    const passwordHash = await hashPassword(newPassword);
    const now = deps.now();
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: auth.user.id },
        data: { passwordHash, passwordChangedAt: now },
      });
      // 今のセッションだけを残し、ほかの端末のセッションを無効にする
      await revokeUserSessions(tx, auth.user.id, now, auth.sessionId);
      await tx.authToken.updateMany({
        where: { userId: auth.user.id, purpose: "password_reset", usedAt: null, deletedAt: null },
        data: { deletedAt: now },
      });
      await recordAudit(tx, {
        actorUserId: auth.user.id,
        action: "password_change",
        result: "success",
        target: { type: "user", id: auth.user.userId },
        ...c.get("client"),
      });
    });
    return c.json({}, 200);
  });

  /** 今のセッションの、使える enable_mfa のチャレンジ */
  const findEnableChallenge = (auth: AuthenticatedSession, now: Date) =>
    prisma.mfaChallenge.findFirst({
      where: {
        userId: auth.user.id,
        purpose: "enable_mfa",
        sessionId: auth.sessionId,
        usedAt: null,
        deletedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { id: "desc" },
    });

  route.post("/mfa-codes", async (c) => {
    enforceRateLimit(deps, c, "mfaCode");
    const auth = c.get("auth");
    if (config.MFA_REQUIRED) throw new AppError("MFA_SETTING_LOCKED");
    if (auth.user.isMfaEnabled) throw new AppError("CONFLICT");
    const now = deps.now();
    const code = generateCode();
    const codeHmac = hmacCode(config.AUTH_SECRET, code);

    const existing = await findEnableChallenge(auth, now);
    let codeExpiresAt: Date;
    let resendCount: number;
    if (existing) {
      if (existing.resendCount >= MFA_MAX_RESENDS) throw new AppError("MFA_RESEND_LIMIT_EXCEEDED");
      const elapsedSeconds = (now.getTime() - existing.lastSentAt.getTime()) / 1000;
      if (elapsedSeconds < MFA_RESEND_INTERVAL_SECONDS) {
        throw rateLimited(MFA_RESEND_INTERVAL_SECONDS - elapsedSeconds);
      }
      codeExpiresAt = codeExpiry(now, existing.expiresAt);
      resendCount = existing.resendCount + 1;
      await prisma.mfaChallenge.update({
        where: { id: existing.id },
        data: { codeHmac, codeExpiresAt, lastSentAt: now, resendCount },
      });
    } else {
      const expiresAt = new Date(now.getTime() + minutes(MFA_CHALLENGE_TTL_MINUTES));
      codeExpiresAt = codeExpiry(now, expiresAt);
      resendCount = 0;
      await prisma.$transaction(async (tx) => {
        await tx.mfaChallenge.updateMany({
          where: { userId: auth.user.id, purpose: "enable_mfa", usedAt: null, deletedAt: null },
          data: { deletedAt: now },
        });
        await tx.mfaChallenge.create({
          data: {
            userId: auth.user.id,
            purpose: "enable_mfa",
            sessionId: auth.sessionId,
            codeHmac,
            codeExpiresAt,
            expiresAt,
            lastSentAt: now,
            createdAt: now,
          },
        });
      });
    }

    try {
      await mailer.send(mfaCodeMail(auth.user.email, code, MFA_CODE_TTL_MINUTES));
    } catch (error) {
      logger.error("failed to send mfa code mail", { error: serializeError(error) });
      throw new AppError("INTERNAL_ERROR");
    }
    return c.json(
      {
        codeExpiresAt: codeExpiresAt.toISOString(),
        remainingResends: MFA_MAX_RESENDS - resendCount,
      },
      200,
    );
  });

  route.put("/mfa", jsonBody(updateMfaSchema), async (c) => {
    const auth = c.get("auth");
    const input = c.req.valid("json");
    if (config.MFA_REQUIRED) throw new AppError("MFA_SETTING_LOCKED");
    if (auth.user.isMfaEnabled === input.enabled) throw new AppError("CONFLICT");
    const now = deps.now();

    if (input.enabled) {
      const challenge = await findEnableChallenge(auth, now);
      const check = challenge
        ? isCodeValid(challenge, input.code, config.AUTH_SECRET, now)
        : { valid: false as const, reason: "challenge_not_found" as const };
      if (!challenge || !check.valid) {
        let remaining = 0;
        await prisma.$transaction(async (tx) => {
          if (challenge) {
            const attempts = challenge.failedAttemptCount + 1;
            const exhausted = attempts >= MFA_MAX_FAILED_ATTEMPTS;
            remaining = MFA_MAX_FAILED_ATTEMPTS - attempts;
            await tx.mfaChallenge.update({
              where: { id: challenge.id },
              data: { failedAttemptCount: attempts, ...(exhausted ? { deletedAt: now } : {}) },
            });
          }
          await recordAudit(tx, {
            actorUserId: auth.user.id,
            action: "mfa_enable",
            result: "failure",
            target: { type: "user", id: auth.user.userId },
            ...c.get("client"),
            detail: { reason: check.reason },
          });
        });
        throw new AppError("MFA_CODE_INVALID", { details: [{ remainingAttempts: remaining }] });
      }

      await prisma.$transaction(async (tx) => {
        // 同じチャレンジを 2 回使えないよう、未使用のときだけ使用済みにする
        const used = await tx.mfaChallenge.updateMany({
          where: { id: challenge.id, usedAt: null, deletedAt: null },
          data: { usedAt: now },
        });
        if (used.count !== 1) {
          throw new AppError("MFA_CODE_INVALID", { details: [{ remainingAttempts: 0 }] });
        }
        await tx.user.update({ where: { id: auth.user.id }, data: { isMfaEnabled: true } });
        await recordAudit(tx, {
          actorUserId: auth.user.id,
          action: "mfa_enable",
          result: "success",
          target: { type: "user", id: auth.user.userId },
          ...c.get("client"),
        });
      });
      return respondWithUser(c);
    }

    await verifyCurrentPassword(c, input.currentPassword, "mfa_disable");
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: auth.user.id }, data: { isMfaEnabled: false } });
      await recordAudit(tx, {
        actorUserId: auth.user.id,
        action: "mfa_disable",
        result: "success",
        target: { type: "user", id: auth.user.userId },
        ...c.get("client"),
      });
    });
    return respondWithUser(c);
  });

  return route;
}
