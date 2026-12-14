// 招待のトークンの発行と招待メール（docs/spec/feature/user-management.md#招待、ADR-020/021）。
// トークンは URL のフラグメントに入れ、サーバーのアクセスログや Referer に残らないようにする。
import type { Tx } from "../db.js";
import { hours, INVITATION_TTL_HOURS } from "../auth/constants.js";
import { generateToken, hashToken } from "../auth/crypto.js";
import type { MailMessage } from "../mail/mailer.js";
import { invitationMail } from "../mail/templates.js";

export interface IssuedToken {
  token: string;
  expiresAt: Date;
}

/** 招待のトークンを作る。同じユーザーの使っていない招待のトークンは無効にする */
export async function issueInvitationToken(
  tx: Tx,
  userId: bigint,
  now: Date,
): Promise<IssuedToken> {
  await tx.authToken.updateMany({
    where: { userId, purpose: "invitation", usedAt: null, deletedAt: null },
    data: { deletedAt: now },
  });
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + hours(INVITATION_TTL_HOURS));
  await tx.authToken.create({
    data: { userId, purpose: "invitation", tokenHash: hashToken(token), expiresAt, createdAt: now },
  });
  return { token, expiresAt };
}

export function invitationUrl(appBaseUrl: string, token: string): string {
  return `${appBaseUrl}/password/setup#token=${encodeURIComponent(token)}`;
}

export function buildInvitationMail(
  appBaseUrl: string,
  user: { email: string; name: string },
  token: string,
): MailMessage {
  return invitationMail(
    user.email,
    user.name,
    invitationUrl(appBaseUrl, token),
    INVITATION_TTL_HOURS,
  );
}
