// イベントログの一覧の API（docs/spec/api/event-logs/list-event-logs.md）。admin だけが使える。
import { Hono } from "hono";
import { z } from "zod";
import type { AppDependencies, AppEnv } from "../context.js";
import { EVENT_STATUSES, EVENT_TYPES } from "../events/event-log.js";
import { requireRole, requireSession } from "../middleware/auth.js";
import { dateTimeSchema, pagingArgs, pagingSchema, resolveRange } from "../pagination.js";
import { queryParams } from "../validation.js";

const listQuery = z.object({
  from: dateTimeSchema.optional(),
  to: dateTimeSchema.optional(),
  eventType: z.enum(EVENT_TYPES).optional(),
  status: z.enum(EVENT_STATUSES).optional(),
  ...pagingSchema,
});

export function eventLogsRoute(deps: AppDependencies) {
  const { prisma } = deps;
  const route = new Hono<AppEnv>();
  route.use(requireSession(deps), requireRole("admin"));

  route.get("/", queryParams(listQuery), async (c) => {
    const { from, to, eventType, status, page, perPage } = c.req.valid("query");
    const { start, end } = resolveRange(from, to, deps.now());
    const where = {
      startedAt: { gte: start, lt: end },
      deletedAt: null,
      ...(eventType ? { eventType } : {}),
      ...(status ? { status } : {}),
    };
    const [items, totalCount] = await Promise.all([
      prisma.eventLog.findMany({
        where,
        orderBy: [{ startedAt: "desc" }, { id: "desc" }],
        ...pagingArgs(page, perPage),
      }),
      prisma.eventLog.count({ where }),
    ]);
    return c.json(
      {
        items: items.map((log) => ({
          id: log.id.toString(),
          eventType: log.eventType,
          name: log.name,
          status: log.status,
          message: log.message,
          detail: log.detail,
          startedAt: log.startedAt.toISOString(),
          finishedAt: log.finishedAt?.toISOString() ?? null,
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
