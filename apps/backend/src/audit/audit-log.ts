// 監査ログの記録（docs/spec/db/tables/audit_logs.md、docs/spec/feature/logs.md）。
// パスワード・トークン・確認コード・パスワードハッシュは、どの項目にも入れない。
import type { Prisma } from "../generated/prisma/client.js";

/** 操作の種類（audit_logs のチェック制約と同じ値） */
export const AUDIT_ACTIONS = [
  "login",
  "mfa_verification",
  "logout",
  "password_reset_request",
  "password_reset",
  "invitation_acceptance",
  "profile_update",
  "avatar_update",
  "avatar_deletion",
  "password_change",
  "mfa_enable",
  "mfa_disable",
  "user_creation",
  "user_update",
  "invitation_resend",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface AuditEntry {
  /** 操作したユーザー（users.id。内部の id）。特定できないときは null */
  actorUserId: bigint | null;
  action: AuditAction;
  result: "success" | "failure";
  target?: { type: "user"; id: string } | undefined;
  ipAddress: string | null;
  userAgent: string | null;
  detail?: Record<string, unknown> | undefined;
}

/** 監査ログを書けるクライアント（PrismaClient かトランザクション） */
export interface AuditWriter {
  auditLog: { create(args: { data: Prisma.AuditLogUncheckedCreateInput }): PromiseLike<unknown> };
}

export async function recordAudit(db: AuditWriter, entry: AuditEntry): Promise<void> {
  await db.auditLog.create({
    data: {
      actorUserId: entry.actorUserId,
      action: entry.action,
      result: entry.result,
      targetType: entry.target?.type ?? null,
      targetId: entry.target?.id ?? null,
      ipAddress: entry.ipAddress,
      userAgent: entry.userAgent,
      ...(entry.detail !== undefined ? { detail: entry.detail as Prisma.InputJsonValue } : {}),
    },
  });
}
