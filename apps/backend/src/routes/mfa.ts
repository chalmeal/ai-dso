// POST /mfa-verifications（確認コードの検証）・POST /mfa-codes（確認コードの再送）
// 設計書: docs/spec/api/auth/create-mfa-verification.md、docs/spec/api/auth/create-mfa-code.md
import { Hono } from "hono";
import { z } from "zod";
import type { AppDependencies, AppEnv } from "../context.js";
import { AppError, rateLimited } from "../errors.js";
import { serializeError } from "../logger.js";
import { recordAudit } from "../audit/audit-log.js";
import {
  MFA_CODE_TTL_MINUTES,
  MFA_MAX_FAILED_ATTEMPTS,
  MFA_MAX_RESENDS,
  MFA_RESEND_INTERVAL_SECONDS,
} from "../auth/constants.js";
import { generateCode, hmacCode } from "../auth/crypto.js";
import { codeExpiry, findUsableLoginChallenge, isCodeValid } from "../auth/mfa.js";
import { completeLogin } from "../auth/sessions.js";
import { mfaCodeMail } from "../mail/templates.js";
import { jsonBody } from "../validation.js";
import { enforceRateLimit } from "./guards.js";

const verificationSchema = z.object({
  challengeToken: z.string().min(1).max(128),
  code: z.string().regex(/^[0-9]{6}$/),
});

const resendSchema = z.object({
  challengeToken: z.string().min(1).max(128),
});

export function mfaVerificationsRoute(deps: AppDependencies) {
  const { prisma, config } = deps;
  const route = new Hono<AppEnv>();

  route.post("/", async (c, next) => {
    enforceRateLimit(deps, c, "mfaVerification");
    await next();
  });

  route.post("/", jsonBody(verificationSchema), async (c) => {
    const { challengeToken, code } = c.req.valid("json");
    const client = c.get("client");
    const now = deps.now();

    const challenge = await findUsableLoginChallenge(prisma, challengeToken, now);
    if (!challenge || challenge.user.deletedAt !== null || challenge.user.status !== "active") {
      throw new AppError("MFA_CHALLENGE_INVALID");
    }

    const check = isCodeValid(challenge, code, config.AUTH_SECRET, now);
    if (!check.valid) {
      const attempts = challenge.failedAttemptCount + 1;
      const exhausted = attempts >= MFA_MAX_FAILED_ATTEMPTS;
      await prisma.$transaction(async (tx) => {
        await tx.mfaChallenge.update({
          where: { id: challenge.id },
          data: { failedAttemptCount: attempts, ...(exhausted ? { deletedAt: now } : {}) },
        });
        await recordAudit(tx, {
          actorUserId: challenge.userId,
          action: "mfa_verification",
          result: "failure",
          ...client,
          detail: { reason: check.reason, ...(exhausted ? { challengeInvalidated: true } : {}) },
        });
      });
      if (exhausted) throw new AppError("MFA_CHALLENGE_INVALID");
      throw new AppError("MFA_CODE_INVALID", {
        details: [{ remainingAttempts: MFA_MAX_FAILED_ATTEMPTS - attempts }],
      });
    }

    const session = await prisma.$transaction(async (tx) => {
      // 同じチャレンジを 2 回使えないよう、未使用のときだけ使用済みにする
      const used = await tx.mfaChallenge.updateMany({
        where: { id: challenge.id, usedAt: null, deletedAt: null },
        data: { usedAt: now },
      });
      if (used.count !== 1) throw new AppError("MFA_CHALLENGE_INVALID");
      const issued = await completeLogin(
        tx,
        challenge.user,
        client,
        now,
        config.SESSION_ABSOLUTE_TIMEOUT_HOURS,
      );
      await recordAudit(tx, {
        actorUserId: challenge.userId,
        action: "mfa_verification",
        result: "success",
        ...client,
      });
      return issued;
    });

    return c.json(
      { sessionToken: session.token, sessionExpiresAt: session.expiresAt.toISOString() },
      200,
    );
  });

  return route;
}

export function mfaCodesRoute(deps: AppDependencies) {
  const { prisma, config, logger, mailer } = deps;
  const route = new Hono<AppEnv>();

  route.post("/", async (c, next) => {
    enforceRateLimit(deps, c, "mfaCode");
    await next();
  });

  route.post("/", jsonBody(resendSchema), async (c) => {
    const { challengeToken } = c.req.valid("json");
    const now = deps.now();

    const challenge = await findUsableLoginChallenge(prisma, challengeToken, now);
    if (!challenge || challenge.user.deletedAt !== null || challenge.user.status !== "active") {
      throw new AppError("MFA_CHALLENGE_INVALID");
    }
    if (challenge.resendCount >= MFA_MAX_RESENDS) {
      throw new AppError("MFA_RESEND_LIMIT_EXCEEDED");
    }
    const elapsedSeconds = (now.getTime() - challenge.lastSentAt.getTime()) / 1000;
    if (elapsedSeconds < MFA_RESEND_INTERVAL_SECONDS) {
      throw rateLimited(MFA_RESEND_INTERVAL_SECONDS - elapsedSeconds);
    }

    const code = generateCode();
    const codeExpiresAt = codeExpiry(now, challenge.expiresAt);
    const resendCount = challenge.resendCount + 1;
    await prisma.mfaChallenge.update({
      where: { id: challenge.id },
      data: {
        codeHmac: hmacCode(config.AUTH_SECRET, code),
        codeExpiresAt,
        lastSentAt: now,
        resendCount,
      },
    });
    try {
      await mailer.send(mfaCodeMail(challenge.user.email, code, MFA_CODE_TTL_MINUTES));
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

  return route;
}
