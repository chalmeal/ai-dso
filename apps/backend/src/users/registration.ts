// ユーザーの登録（1 人ずつの登録と、CSV での登録で共通）。
// 設計書: docs/spec/api/users/create-user.md、create-user-import.md
// 招待中（invited）のユーザーを作り、招待のトークンを発行し、監査ログを記録する。
// トランザクションの中で呼び、招待メールはコミットしたあとに呼び出し元で送る。
import type { Tx } from "../db.js";
import { recordAudit } from "../audit/audit-log.js";
import { generateUserId } from "../auth/crypto.js";
import { issueInvitationToken } from "./invitations.js";
import { userRowSelect } from "./user-response.js";

export interface NewUser {
  name: string;
  email: string;
  role: "admin" | "normal";
}

/** 監査ログに書く、操作した人とクライアントの情報 */
export interface AuditActor {
  actorUserId: bigint;
  ipAddress: string | null;
  userAgent: string | null;
}

export async function createInvitedUser(
  tx: Tx,
  input: NewUser,
  options: { now: Date; actor: AuditActor; source?: "csv" },
) {
  const { name, email, role } = input;
  const created = await tx.user.create({
    data: {
      userId: generateUserId(),
      email,
      name,
      role,
      status: "invited",
      createdAt: options.now,
    },
    select: userRowSelect,
  });
  const issued = await issueInvitationToken(tx, created.id, options.now);
  await recordAudit(tx, {
    ...options.actor,
    action: "user_creation",
    result: "success",
    target: { type: "user", id: created.userId },
    detail: { role, ...(options.source ? { source: options.source } : {}) },
  });
  return { user: created, token: issued.token };
}
