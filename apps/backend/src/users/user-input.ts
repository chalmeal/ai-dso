// ユーザーの入力チェック（1 人ずつの登録・変更と、CSV での登録で共通）。
// 設計書: docs/spec/api/users/create-user.md、create-user-import-validation.md
import { z } from "zod";
import type { Tx } from "../db.js";

/** ユーザー名: 前後の空白を除いて 1〜50 文字。制御文字は不可 */
export const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .refine((value) => !/\p{Cc}/u.test(value), { message: "control_character" });

/** メールアドレス: 前後の空白を除き、形式と長さを確かめてから英小文字にする */
export const emailSchema = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((value) => value.toLowerCase());

export const roleSchema = z.enum(["admin", "normal"]);

/** メールアドレスの一意制約の違反（部分一意インデックス uq_users_email） */
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

/** 削除されていない別のユーザーがメールアドレスを使っているか */
export async function isEmailUsed(
  db: Pick<Tx, "user">,
  email: string,
  exceptId?: bigint,
): Promise<boolean> {
  const used = await db.user.findFirst({
    where: {
      email,
      deletedAt: null,
      ...(exceptId !== undefined ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  return used !== null;
}

/** メールアドレスを読めるクライアント（PrismaClient かトランザクション） */
export interface EmailReader {
  user: {
    findMany(args: {
      where: { email: { in: string[] }; deletedAt: null };
      select: { email: true };
    }): PromiseLike<{ email: string }[]>;
  };
}

/** 削除されていないユーザーが使っているメールアドレスのうち、指定したものを返す */
export async function findUsedEmails(
  db: EmailReader,
  emails: readonly string[],
): Promise<Set<string>> {
  if (emails.length === 0) return new Set();
  const used = await db.user.findMany({
    where: { email: { in: [...emails] }, deletedAt: null },
    select: { email: true },
  });
  return new Set(used.map((user) => user.email));
}
