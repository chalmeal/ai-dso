// MFA の確認コードのチャレンジ（docs/spec/db/tables/mfa_challenges.md、ADR-019）。
// 確認コードそのものは保存せず、AUTH_SECRET を鍵にした HMAC だけを保存する。
import type { Db, Tx } from "../db.js";
import { MFA_CHALLENGE_TTL_MINUTES, MFA_CODE_TTL_MINUTES, minutes } from "./constants.js";
import { generateCode, generateToken, hashToken, hmacCode, safeEqualHex } from "./crypto.js";

export interface NewChallenge {
  challengeToken: string;
  code: string;
  expiresAt: Date;
  codeExpiresAt: Date;
}

/** ログインの途中のチャレンジを作る。同じユーザーの使っていないログインのチャレンジは無効にする */
export async function createLoginChallenge(
  tx: Tx,
  userId: bigint,
  now: Date,
  secret: string,
): Promise<NewChallenge> {
  await tx.mfaChallenge.updateMany({
    where: { userId, purpose: "login", usedAt: null, deletedAt: null },
    data: { deletedAt: now },
  });
  const challengeToken = generateToken();
  const code = generateCode();
  const expiresAt = new Date(now.getTime() + minutes(MFA_CHALLENGE_TTL_MINUTES));
  const codeExpiresAt = codeExpiry(now, expiresAt);
  await tx.mfaChallenge.create({
    data: {
      userId,
      purpose: "login",
      challengeTokenHash: hashToken(challengeToken),
      codeHmac: hmacCode(secret, code),
      codeExpiresAt,
      expiresAt,
      lastSentAt: now,
      createdAt: now,
    },
  });
  return { challengeToken, code, expiresAt, codeExpiresAt };
}

/** 確認コードの期限: 送ってから 10 分。ただしチャレンジの期限を超えない */
export function codeExpiry(now: Date, challengeExpiresAt: Date): Date {
  const candidate = now.getTime() + minutes(MFA_CODE_TTL_MINUTES);
  return new Date(Math.min(candidate, challengeExpiresAt.getTime()));
}

/** 仮トークンから、使えるログインのチャレンジを探す（未使用・無効でない・期限内） */
export async function findUsableLoginChallenge(db: Db, challengeToken: string, now: Date) {
  // challenge_token_hash の一意制約は部分インデックス（NULL を除く）のため、findFirst で探す
  const challenge = await db.mfaChallenge.findFirst({
    where: { challengeTokenHash: hashToken(challengeToken) },
    include: { user: true },
  });
  if (
    !challenge ||
    challenge.purpose !== "login" ||
    challenge.usedAt !== null ||
    challenge.deletedAt !== null ||
    challenge.expiresAt.getTime() <= now.getTime()
  ) {
    return null;
  }
  return challenge;
}

/** 確認コードが正しく、期限内かを確かめる（比較は一定時間で行う） */
export function isCodeValid(
  challenge: { codeHmac: string; codeExpiresAt: Date },
  code: string,
  secret: string,
  now: Date,
): { valid: boolean; reason?: "code_invalid" | "code_expired" } {
  const matches = safeEqualHex(challenge.codeHmac, hmacCode(secret, code));
  if (!matches) return { valid: false, reason: "code_invalid" };
  if (challenge.codeExpiresAt.getTime() <= now.getTime())
    return { valid: false, reason: "code_expired" };
  return { valid: true };
}

/** 送り先のメールアドレスの一部を伏せる（例: t***@example.com） */
export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  const first = [...local][0] ?? "";
  return `${first}***@${domain}`;
}
