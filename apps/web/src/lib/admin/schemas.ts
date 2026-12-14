// 管理者設定の API のレスポンスの形（docs/spec/api/users/、audit-logs/、event-logs/）。
import { z } from "zod";

export const adminUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["admin", "normal"]),
  status: z.enum(["invited", "active", "disabled"]),
  isMfaEnabled: z.boolean(),
  hasAvatar: z.boolean(),
  avatarUpdatedAt: z.string().nullable(),
  lastLoginAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

const page = { page: z.number(), perPage: z.number(), totalCount: z.number() };

export const userListSchema = z.object({ items: z.array(adminUserSchema), ...page });
export type UserList = z.infer<typeof userListSchema>;

export const userMutationSchema = z.object({
  user: adminUserSchema,
  invitationEmailSent: z.boolean(),
});

export const invitationSchema = z.object({
  invitationEmailSent: z.boolean(),
  expiresAt: z.string(),
});

/** 補足の情報（detail）。中身は画面でテキストとして表示する */
const detailSchema = z.record(z.string(), z.unknown()).nullable();

export const auditLogSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  actor: z.object({ id: z.string(), name: z.string(), hasAvatar: z.boolean() }).nullable(),
  action: z.string(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  result: z.string(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  detail: detailSchema,
});
export type AuditLog = z.infer<typeof auditLogSchema>;
export const auditLogListSchema = z.object({ items: z.array(auditLogSchema), ...page });

export const eventLogSchema = z.object({
  id: z.string(),
  eventType: z.string(),
  name: z.string(),
  status: z.string(),
  message: z.string().nullable(),
  detail: detailSchema,
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type EventLog = z.infer<typeof eventLogSchema>;
export const eventLogListSchema = z.object({ items: z.array(eventLogSchema), ...page });
