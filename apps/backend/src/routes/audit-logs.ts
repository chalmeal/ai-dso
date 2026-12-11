// 監査ログの一覧の API（docs/spec/api/audit-logs/list-audit-logs.md）。admin だけが使える。
// 監査ログの閲覧そのものは、監査ログに記録しない。
import { Hono } from "hono";
import { z } from "zod";
import type { AppDependencies, AppEnv } from "../context.js";
import { AUDIT_ACTIONS } from "../audit/audit-log.js";
import { USER_ID_PATTERN } from "../auth/crypto.js";
import { requireRole, requireSession } from "../middleware/auth.js";
import { dateTimeSchema, pagingArgs, pagingSchema, resolveRange } from "../pagination.js";
import { queryParams } from "../validation.js";

const listQuery = z.object({
  from: dateTimeSchema.optional(),
  to: dateTimeSchema.optional(),
  actorUserId: z.string().regex(USER_ID_PATTERN).optional(),
  action: z.enum(AUDIT_ACTIONS).optional(),
  result: z.enum(["success", "failure"]).optional(),
  ...pagingSchema,
});

export function auditLogsRoute(deps: AppDependencies) {
  const { prisma } = deps;
  const route = new Hono<AppEnv>();
  route.use(requireSession(deps), requireRole("admin"));

  route.get("/", queryParams(listQuery), async (c) => {
    const { from, to, actorUserId, action, result, page, perPage } = c.req.valid("query");
    const { start, end } = resolveRange(from, to, deps.now());
    const where = {
      createdAt: { gte: start, lt: end },
      deletedAt: null,
      // 削除済みのユーザーが操作したログも絞り込めるよう、users.deleted_at は見ない
      ...(actorUserId ? { actor: { userId: actorUserId } } : {}),
      ...(action ? { action } : {}),
      ...(result ? { result } : {}),
    };
    const [items, totalCount] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        select: {
          id: true,
          createdAt: true,
          action: true,
          targetType: true,
          targetId: true,
          result: true,
          ipAddress: true,
          userAgent: true,
          detail: true,
          // avatar_image は読まない（有無だけを返す）
          actor: { select: { userId: true, name: true, avatarContentType: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        ...pagingArgs(page, perPage),
      }),
      prisma.auditLog.count({ where }),
    ]);
    return c.json(
      {
        items: items.map((log) => ({
          id: log.id.toString(),
          createdAt: log.createdAt.toISOString(),
          actor: log.actor
            ? {
                id: log.actor.userId,
                name: log.actor.name,
                hasAvatar: log.actor.avatarContentType !== null,
              }
            : null,
          action: log.action,
          targetType: log.targetType,
          targetId: log.targetId,
          result: log.result,
          ipAddress: log.ipAddress,
          userAgent: log.userAgent,
          detail: log.detail,
        })),
        page,
        perPage,
        totalCount,
      },
      200,
    );
  });

  return route;
}
