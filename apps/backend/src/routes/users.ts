// ユーザーの API（ユーザー管理とアイコンの取得）。
// 設計書: docs/spec/api/users/（list-users・create-user・get-user・update-user・create-user-invitation・
// get-user-avatar）、docs/spec/feature/user-management.md
// アイコンの取得はログイン中のユーザーなら誰でも使える。それ以外は admin だけ（ASVS V8）。
import { Hono, type Context } from "hono";
import { z } from "zod";
import type { AppDependencies, AppEnv } from "../context.js";
import type { Tx } from "../db.js";
import { AppError } from "../errors.js";
import { serializeError } from "../logger.js";
import { recordAudit } from "../audit/audit-log.js";
import { generateUserId, USER_ID_PATTERN } from "../auth/crypto.js";
import { revokeUserSessions } from "../auth/sessions.js";
import type { MailMessage } from "../mail/mailer.js";
import { emailChangedMail } from "../mail/templates.js";
import { requireRole, requireSession } from "../middleware/auth.js";
import { pagingArgs, pagingSchema } from "../pagination.js";
import { buildInvitationMail, issueInvitationToken } from "../users/invitations.js";
import { nextStatus } from "../users/status.js";
import { userResponse, userRowSelect } from "../users/user-response.js";
import { jsonBody, pathParams, queryParams, validationError } from "../validation.js";

const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .refine((value) => !/\p{Cc}/u.test(value), { message: "control_character" });

/** メールアドレス: 前後の空白を除き、形式と長さを確かめてから英小文字にする */
const emailSchema = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((value) => value.toLowerCase());

const roleSchema = z.enum(["admin", "normal"]);

const userIdParam = z.object({ userId: z.string().regex(USER_ID_PATTERN) });

const listQuery = z.object({
  q: z.string().trim().min(1).max(254).optional(),
  role: roleSchema.optional(),
  status: z.enum(["invited", "active", "disabled"]).optional(),
  ...pagingSchema,
  sort: z
    .enum(["createdAt", "-createdAt", "name", "-name", "lastLoginAt", "-lastLoginAt"])
    .default("-createdAt"),
});

const createBody = z.strictObject({ name: nameSchema, email: emailSchema, role: roleSchema });

const updateBody = z
  .strictObject({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    role: roleSchema.optional(),
    status: z.enum(["active", "disabled"]).optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: "no_fields",
  });

/** LIKE のワイルドカード（% と _）と、エスケープの文字（\）を文字として扱う */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** メールアドレスの一意制約の違反（部分一意インデックス uq_users_email） */
function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export function usersRoute(deps: AppDependencies) {
  const { prisma, config, logger, mailer } = deps;
  const route = new Hono<AppEnv>();
  route.use(requireSession(deps));
  const adminOnly = requireRole("admin");

  /** コミットしたあとにメールを送る。失敗してもログに出すだけ（送れたかを返す） */
  const trySend = async (message: MailMessage, kind: string): Promise<boolean> => {
    try {
      await mailer.send(message);
      return true;
    } catch (error) {
      logger.error("failed to send mail", { kind, error: serializeError(error) });
      return false;
    }
  };

  const findUser = (userId: string) =>
    prisma.user.findFirst({ where: { userId, deletedAt: null }, select: userRowSelect });

  /** 削除されていない別のユーザーがメールアドレスを使っていたら 409 */
  const assertEmailUnused = async (tx: Tx, email: string, exceptId?: bigint) => {
    const used = await tx.user.findFirst({
      where: {
        email,
        deletedAt: null,
        ...(exceptId !== undefined ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (used) throw new AppError("EMAIL_ALREADY_USED");
  };

  const audit = (c: Context<AppEnv>) => ({
    actorUserId: c.get("auth").user.id,
    ...c.get("client"),
  });

  // ログイン中のユーザーなら、誰のアイコンでも取得できる（画面の表示に使う）
  route.get("/:userId/avatar", async (c) => {
    const userId = c.req.param("userId");
    if (!USER_ID_PATTERN.test(userId)) {
      throw validationError([{ field: "userId", reason: "invalid_format" }]);
    }
    // 画像の列は既定では読まない設定（ADR-023）のため、ここでだけ明示して読む
    const user = await prisma.user.findFirst({
      where: { userId, deletedAt: null },
      select: { avatarImage: true, avatarContentType: true },
    });
    if (!user?.avatarImage || !user.avatarContentType) throw new AppError("NOT_FOUND");
    return c.body(new Uint8Array(user.avatarImage), 200, {
      "Content-Type": user.avatarContentType,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
      "Cache-Control": "private, max-age=300",
    });
  });

  route.get("/", adminOnly, queryParams(listQuery), async (c) => {
    const { q, role, status, page, perPage, sort } = c.req.valid("query");
    const pattern = q ? escapeLike(q) : undefined;
    const where = {
      deletedAt: null,
      ...(role ? { role } : {}),
      ...(status ? { status } : {}),
      ...(pattern
        ? {
            OR: [
              { name: { contains: pattern, mode: "insensitive" as const } },
              { email: { contains: pattern, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
    const direction = sort.startsWith("-") ? ("desc" as const) : ("asc" as const);
    const key = sort.replace(/^-/, "") as "createdAt" | "name" | "lastLoginAt";
    const order =
      key === "lastLoginAt"
        ? { lastLoginAt: { sort: direction, nulls: "last" as const } }
        : { [key]: direction };
    const [items, totalCount] = await Promise.all([
      prisma.user.findMany({
        where,
        select: userRowSelect,
        // 同じ値のときは ID の降順
        orderBy: [order, { id: "desc" }],
        ...pagingArgs(page, perPage),
      }),
      prisma.user.count({ where }),
    ]);
    return c.json({ items: items.map(userResponse), page, perPage, totalCount }, 200);
  });

  route.post("/", adminOnly, jsonBody(createBody), async (c) => {
    const { name, email, role } = c.req.valid("json");
    const now = deps.now();
    let result;
    try {
      result = await prisma.$transaction(async (tx) => {
        await assertEmailUnused(tx, email);
        const created = await tx.user.create({
          data: { userId: generateUserId(), email, name, role, status: "invited", createdAt: now },
          select: userRowSelect,
        });
        const issued = await issueInvitationToken(tx, created.id, now);
        await recordAudit(tx, {
          ...audit(c),
          action: "user_creation",
          result: "success",
          target: { type: "user", id: created.userId },
          detail: { role },
        });
        return { user: created, token: issued.token };
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError("EMAIL_ALREADY_USED");
      throw error;
    }
    const invitationEmailSent = await trySend(
      buildInvitationMail(config.APP_BASE_URL, result.user, result.token),
      "invitation",
    );
    return c.json({ user: userResponse(result.user), invitationEmailSent }, 201);
  });

  route.get("/:userId", adminOnly, pathParams(userIdParam), async (c) => {
    const user = await findUser(c.req.valid("param").userId);
    if (!user) throw new AppError("NOT_FOUND");
    return c.json(userResponse(user), 200);
  });

  route.patch("/:userId", adminOnly, pathParams(userIdParam), jsonBody(updateBody), async (c) => {
    const auth = c.get("auth");
    const input = c.req.valid("json");
    const target = await findUser(c.req.valid("param").userId);
    if (!target) throw new AppError("NOT_FOUND");

    const isSelf = target.id === auth.user.id;
    const newStatus = input.status
      ? nextStatus(target.status, input.status, target.passwordHash !== null)
      : target.status;
    const roleChanged = input.role !== undefined && input.role !== target.role;
    const statusChanged = newStatus !== target.status;
    // 管理者が 0 人にならないよう、自分自身のロールの変更と無効化はできない
    if (isSelf && (roleChanged || (statusChanged && newStatus === "disabled"))) {
      throw new AppError("SELF_MODIFICATION_FORBIDDEN");
    }
    if (newStatus === undefined) throw new AppError("INVALID_STATUS_TRANSITION");

    const nameChanged = input.name !== undefined && input.name !== target.name;
    const emailChanged = input.email !== undefined && input.email !== target.email;
    const changedFields = [
      nameChanged && "name",
      emailChanged && "email",
      roleChanged && "role",
      statusChanged && "status",
    ].filter((field): field is string => typeof field === "string");
    // 変えた項目がなければ何もしない（エラーにしない）
    if (changedFields.length === 0) {
      return c.json({ user: userResponse(target), invitationEmailSent: false }, 200);
    }

    const disabled = statusChanged && newStatus === "disabled";
    // 招待中のままメールアドレスを変えた、または無効から招待中に戻したときは、招待を送り直す
    const needsInvitation =
      (emailChanged && newStatus === "invited") || (statusChanged && newStatus === "invited");
    const now = deps.now();
    let result;
    try {
      result = await prisma.$transaction(async (tx) => {
        if (emailChanged && input.email) await assertEmailUnused(tx, input.email, target.id);
        const updated = await tx.user.update({
          where: { id: target.id },
          data: {
            ...(nameChanged && input.name !== undefined ? { name: input.name } : {}),
            ...(emailChanged && input.email !== undefined ? { email: input.email } : {}),
            ...(roleChanged && input.role !== undefined ? { role: input.role } : {}),
            ...(statusChanged ? { status: newStatus } : {}),
          },
          select: userRowSelect,
        });
        if (roleChanged || disabled || emailChanged) {
          await revokeUserSessions(tx, target.id, now);
        }
        if (disabled || emailChanged) {
          await tx.authToken.updateMany({
            where: { userId: target.id, usedAt: null, deletedAt: null },
            data: { deletedAt: now },
          });
        }
        const issued = needsInvitation ? await issueInvitationToken(tx, target.id, now) : undefined;
        await recordAudit(tx, {
          ...audit(c),
          action: "user_update",
          result: "success",
          target: { type: "user", id: target.userId },
          detail: {
            changedFields,
            ...(roleChanged || statusChanged
              ? {
                  before: {
                    ...(roleChanged ? { role: target.role } : {}),
                    ...(statusChanged ? { status: target.status } : {}),
                  },
                  after: {
                    ...(roleChanged ? { role: input.role } : {}),
                    ...(statusChanged ? { status: newStatus } : {}),
                  },
                }
              : {}),
          },
        });
        return { user: updated, token: issued?.token };
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError("EMAIL_ALREADY_USED");
      throw error;
    }

    if (emailChanged) {
      await trySend(emailChangedMail(target.email, target.name), "email_changed");
    }
    const invitationEmailSent = result.token
      ? await trySend(
          buildInvitationMail(config.APP_BASE_URL, result.user, result.token),
          "invitation",
        )
      : false;
    return c.json({ user: userResponse(result.user), invitationEmailSent }, 200);
  });

  route.post("/:userId/invitations", adminOnly, pathParams(userIdParam), async (c) => {
    const target = await findUser(c.req.valid("param").userId);
    if (!target) throw new AppError("NOT_FOUND");
    if (target.status !== "invited") throw new AppError("USER_NOT_INVITED");
    const now = deps.now();
    const issued = await prisma.$transaction(async (tx) => {
      const token = await issueInvitationToken(tx, target.id, now);
      await recordAudit(tx, {
        ...audit(c),
        action: "invitation_resend",
        result: "success",
        target: { type: "user", id: target.userId },
      });
      return token;
    });
    const sent = await trySend(
      buildInvitationMail(config.APP_BASE_URL, target, issued.token),
      "invitation",
    );
    if (!sent) throw new AppError("INTERNAL_ERROR");
    return c.json({ invitationEmailSent: true, expiresAt: issued.expiresAt.toISOString() }, 201);
  });

  return route;
}
