// セッションの発行・検証・失効（docs/spec/feature/authentication.md#セッション、docs/spec/db/tables/sessions.md、ADR-018）。
// トークンそのものは保存せず、SHA-256 のハッシュだけを保存する。
import type { Db, Tx } from "../db.js";
import type { ClientInfo } from "../context.js";
import { hours, minutes, SESSION_TOUCH_INTERVAL_SECONDS } from "./constants.js";
import { generateToken, hashToken } from "./crypto.js";

export interface SessionUser {
  id: bigint;
  userId: string;
  email: string;
  name: string;
  role: string;
  status: string;
  isMfaEnabled: boolean;
  avatarContentType: string | null;
  updatedAt: Date;
  passwordHash: string | null;
  passwordChangedAt: Date | null;
}

export interface AuthenticatedSession {
  sessionId: bigint;
  previousLoginAt: Date | null;
  user: SessionUser;
}

export interface IssuedSession {
  token: string;
  expiresAt: Date;
}

/**
 * ログインを完了する: セッションを作り、users.last_login_at を更新する。
 * 更新前の last_login_at は sessions.previous_login_at に残す（画面の「前回のログイン日時」）。
 */
export async function completeLogin(
  tx: Tx,
  user: { id: bigint; lastLoginAt: Date | null },
  client: ClientInfo,
  now: Date,
  absoluteTimeoutHours: number,
): Promise<IssuedSession> {
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + hours(absoluteTimeoutHours));
  await tx.session.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      ipAddress: client.ipAddress,
      userAgent: client.userAgent,
      previousLoginAt: user.lastLoginAt,
      lastAccessedAt: now,
      expiresAt,
      createdAt: now,
    },
  });
  await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
  return { token, expiresAt };
}

/**
 * セッションのトークンを確かめる。有効なのは、無効にしていない・絶対期限の前・操作がないときの期限の前で、
 * ユーザーが削除されておらず状態が active のときだけ。無効なら null を返す。
 */
export async function verifySession(
  db: Db,
  token: string,
  now: Date,
  idleTimeoutMinutes: number,
): Promise<AuthenticatedSession | null> {
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session) return null;
  const { user } = session;
  const idleDeadline = session.lastAccessedAt.getTime() + minutes(idleTimeoutMinutes);
  if (
    session.deletedAt !== null ||
    session.expiresAt.getTime() <= now.getTime() ||
    idleDeadline <= now.getTime() ||
    user.deletedAt !== null ||
    user.status !== "active"
  ) {
    return null;
  }
  // 書き込みを減らすため、前回の更新から一定時間たったときだけ last_accessed_at を更新する
  if (now.getTime() - session.lastAccessedAt.getTime() >= SESSION_TOUCH_INTERVAL_SECONDS * 1000) {
    await db.session.update({ where: { id: session.id }, data: { lastAccessedAt: now } });
  }
  return {
    sessionId: session.id,
    previousLoginAt: session.previousLoginAt,
    user: {
      id: user.id,
      userId: user.userId,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      isMfaEnabled: user.isMfaEnabled,
      avatarContentType: user.avatarContentType,
      updatedAt: user.updatedAt,
      passwordHash: user.passwordHash,
      passwordChangedAt: user.passwordChangedAt,
    },
  };
}

/** 1 つのセッションを無効にする */
export async function revokeSession(db: Db | Tx, sessionId: bigint, now: Date): Promise<void> {
  await db.session.updateMany({
    where: { id: sessionId, deletedAt: null },
    data: { deletedAt: now },
  });
}

/** ユーザーのセッションをすべて無効にする（exceptSessionId を除く） */
export async function revokeUserSessions(
  db: Db | Tx,
  userId: bigint,
  now: Date,
  exceptSessionId?: bigint,
): Promise<void> {
  await db.session.updateMany({
    where: {
      userId,
      deletedAt: null,
      ...(exceptSessionId !== undefined ? { id: { not: exceptSessionId } } : {}),
    },
    data: { deletedAt: now },
  });
}
