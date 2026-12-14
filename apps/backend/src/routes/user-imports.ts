// CSV でのユーザーの登録の API（確認と登録）。admin だけが使える（ASVS V8）。
// 設計書: docs/spec/api/users/create-user-import-validation.md・create-user-import.md、
// docs/spec/feature/user-management.md#csv-での登録
// CSV の読み取り（文字コードの判別と解析）は web が行い、ここには行を JSON で受け取る。
// 1 行でも誤りがあれば何も登録しない。登録は 1 つのトランザクションで行う。
import { zValidator } from "@hono/zod-validator";
import { Hono, type Context } from "hono";
import { z } from "zod";
import type { AppDependencies, AppEnv } from "../context.js";
import { serializeError } from "../logger.js";
import { requireRole, requireSession } from "../middleware/auth.js";
import { buildInvitationMail } from "../users/invitations.js";
import { createInvitedUser, type NewUser } from "../users/registration.js";
import {
  emailSchema,
  type EmailReader,
  findUsedEmails,
  isUniqueViolation,
  nameSchema,
  roleSchema,
} from "../users/user-input.js";
import { userResponse } from "../users/user-response.js";
import { validationError } from "../validation.js";

/** 1 回に登録できる件数の上限 */
export const USER_IMPORT_MAX_ROWS = 100;

/** 登録をまとめて行うトランザクションの時間の上限（100 件で数秒の見込み） */
const IMPORT_TRANSACTION_TIMEOUT_MS = 30_000;

const rowSchema = z.strictObject({
  line: z.number().int().min(2).max(100_000),
  name: z.string(),
  email: z.string(),
  role: z.string(),
});

const importBody = z.strictObject({
  rows: z.array(rowSchema).min(1).max(USER_IMPORT_MAX_ROWS),
});

type ImportRow = z.infer<typeof rowSchema>;

/** 行の誤り。details にそのまま入れる（入力された値は入れない） */
interface RowIssue {
  line: number;
  field: "name" | "email" | "role";
  reason: "invalid" | "duplicate_in_file" | "already_used";
}

/** ボディの形が正しくないときは、行ごとの確認をせずに 400（field: "rows"） */
const importBodyValidator = zValidator("json", importBody, (result) => {
  if (!result.success) throw validationError([{ field: "rows", reason: "invalid" }]);
});

/** 行を確かめる。誤りがなければ登録する内容を、あれば誤りを返す */
async function checkRows(
  db: EmailReader,
  rows: readonly ImportRow[],
): Promise<{ issues: RowIssue[]; users: (NewUser & { line: number })[] }> {
  const issues: RowIssue[] = [];
  const parsed = rows.map((row) => {
    const name = nameSchema.safeParse(row.name);
    const email = emailSchema.safeParse(row.email);
    const role = roleSchema.safeParse(row.role);
    return {
      line: row.line,
      name: name.success ? name.data : undefined,
      email: email.success ? email.data : undefined,
      role: role.success ? role.data : undefined,
    };
  });

  // ファイルの中の重複（英小文字にしたあとで比べる）
  const emailCounts = new Map<string, number>();
  for (const row of parsed) {
    if (row.email) emailCounts.set(row.email, (emailCounts.get(row.email) ?? 0) + 1);
  }
  const uniqueEmails = [...emailCounts].filter(([, count]) => count === 1).map(([email]) => email);
  const usedEmails = await findUsedEmails(db, uniqueEmails);

  const users: (NewUser & { line: number })[] = [];
  for (const row of parsed) {
    const rowIssues: RowIssue[] = [];
    if (row.name === undefined)
      rowIssues.push({ line: row.line, field: "name", reason: "invalid" });
    if (row.email === undefined) {
      rowIssues.push({ line: row.line, field: "email", reason: "invalid" });
    } else if ((emailCounts.get(row.email) ?? 0) > 1) {
      rowIssues.push({ line: row.line, field: "email", reason: "duplicate_in_file" });
    } else if (usedEmails.has(row.email)) {
      rowIssues.push({ line: row.line, field: "email", reason: "already_used" });
    }
    if (row.role === undefined)
      rowIssues.push({ line: row.line, field: "role", reason: "invalid" });

    if (rowIssues.length > 0) {
      issues.push(...rowIssues);
    } else if (row.name !== undefined && row.email !== undefined && row.role !== undefined) {
      users.push({ line: row.line, name: row.name, email: row.email, role: row.role });
    }
  }
  return { issues, users };
}

const audit = (c: Context<AppEnv>) => ({
  actorUserId: c.get("auth").user.id,
  ...c.get("client"),
});

/** POST /user-import-validations: 確かめるだけで、何も登録しない */
export function userImportValidationsRoute(deps: AppDependencies) {
  const route = new Hono<AppEnv>();
  route.use(requireSession(deps));
  route.post("/", requireRole("admin"), importBodyValidator, async (c) => {
    const { issues, users } = await checkRows(deps.prisma, c.req.valid("json").rows);
    if (issues.length > 0) throw validationError(issues);
    return c.json({ count: users.length }, 200);
  });
  return route;
}

/** POST /user-imports: 確かめ直してから、全員をまとめて登録し、招待メールを送る */
export function userImportsRoute(deps: AppDependencies) {
  const { prisma, config, logger, mailer } = deps;
  const route = new Hono<AppEnv>();
  route.use(requireSession(deps));
  route.post("/", requireRole("admin"), importBodyValidator, async (c) => {
    const { rows } = c.req.valid("json");
    const checked = await checkRows(prisma, rows);
    if (checked.issues.length > 0) throw validationError(checked.issues);

    const now = deps.now();
    const actor = audit(c);
    let created;
    try {
      created = await prisma.$transaction(
        async (tx) => {
          const results = [];
          for (const { line, ...input } of checked.users) {
            const result = await createInvitedUser(tx, input, { now, actor, source: "csv" });
            results.push({ line, ...result });
          }
          return results;
        },
        { timeout: IMPORT_TRANSACTION_TIMEOUT_MS },
      );
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // 確かめてから登録するまでの間に、ほかの管理者が同じメールアドレスを登録した。
      // すべて取り消されているので、確かめ直して誤りの行を返す
      const rechecked = await checkRows(prisma, rows);
      throw validationError(
        rechecked.issues.length > 0
          ? rechecked.issues
          : [{ field: "rows", reason: "already_used" }],
      );
    }

    // コミットしたあとに 1 人ずつ送る。送れなくても登録は取り消さない（メールアドレスはログに出さない）
    const invitationFailures: { line: number; id: string; email: string }[] = [];
    for (const { line, user, token } of created) {
      try {
        await mailer.send(buildInvitationMail(config.APP_BASE_URL, user, token));
      } catch (error) {
        logger.error("failed to send mail", { kind: "invitation", error: serializeError(error) });
        invitationFailures.push({ line, id: user.userId, email: user.email });
      }
    }
    return c.json(
      { users: created.map(({ user }) => userResponse(user)), invitationFailures },
      201,
    );
  });
  return route;
}
