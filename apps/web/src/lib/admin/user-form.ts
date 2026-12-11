// ユーザーの登録・編集の入力チェック（画面と Server Action で使う。backend でも確かめる）。
// 設計書: docs/spec/screen/user-create.md、docs/spec/screen/user-edit.md
import { z } from "zod";
import type { AdminUser } from "@/lib/admin/schemas";
import { nameSchema } from "@/lib/profile-schema";

export const EMAIL_MESSAGE = "メールアドレスを正しい形式で、254 文字以内で入力してください。";
export const ROLE_MESSAGE = "ロールを選んでください。";

const email = z
  .string()
  .trim()
  .min(1, EMAIL_MESSAGE)
  .max(254, EMAIL_MESSAGE)
  .pipe(z.email(EMAIL_MESSAGE));

const role = z.enum(["admin", "normal"], { error: ROLE_MESSAGE });

export const userCreateSchema = z.object({ name: nameSchema, email, role });
export type UserCreateInput = z.infer<typeof userCreateSchema>;

export const userEditSchema = z.object({
  name: nameSchema,
  email,
  role,
  status: z.enum(["active", "disabled"]),
});
export type UserEditInput = z.infer<typeof userEditSchema>;

/** 保存で送る内容（変えた項目だけ） */
export const userUpdateSchema = userEditSchema.partial();

const INVITATION_FAILED =
  "ユーザーの情報を保存しましたが、招待メールを送れませんでした。時間をおいて「招待を再送」を押してください。";

/** 変えた項目だけを取り出す */
export function changedValues(before: UserEditInput, after: UserEditInput): Partial<UserEditInput> {
  const changes: Partial<UserEditInput> = {};
  if (after.name.trim() !== before.name) changes.name = after.name;
  if (after.email.trim().toLowerCase() !== before.email) changes.email = after.email;
  if (after.role !== before.role) changes.role = after.role;
  if (after.status !== before.status) changes.status = after.status;
  return changes;
}

/** 保存のあとに表示するメッセージ（招待を送り直したときは、送れたかどうかで変える） */
export function savedMessage(
  before: AdminUser,
  changes: Partial<UserEditInput>,
  after: AdminUser,
  invitationEmailSent: boolean,
): { type: "success" | "error"; text: string } {
  const reactivated = before.status === "disabled" && after.status === "invited";
  const reinvited = before.status === "invited" && changes.email !== undefined;
  if (reactivated || reinvited) {
    if (!invitationEmailSent) return { type: "error", text: INVITATION_FAILED };
    return {
      type: "success",
      text: reactivated
        ? "ユーザーを有効にしました。パスワードが未設定のため、招待メールを送りました。"
        : "ユーザーの情報を保存し、新しいメールアドレスに招待メールを送りました。",
    };
  }
  return { type: "success", text: "ユーザーの情報を保存しました。" };
}
