"use server";

// 管理者設定 > ユーザーの操作。設計書: docs/spec/screen/user-create.md、docs/spec/screen/user-edit.md
// 権限の確認は backend が行う（normal が呼んでも 403 になる）。
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { invitationSchema, userMutationSchema, type AdminUser } from "@/lib/admin/schemas";
import {
  EMAIL_MESSAGE,
  ROLE_MESSAGE,
  userCreateSchema,
  userUpdateSchema,
} from "@/lib/admin/user-form";
import { redirectIfUnauthenticated } from "@/lib/me";
import { NAME_MESSAGE } from "@/lib/profile-schema";
import { api } from "@/lib/session";
import { USER_ID_PATTERN } from "@/lib/user-id";

const EMAIL_USED =
  "このメールアドレスはすでに使われています。別のメールアドレスを入力してください。";

/** VALIDATION_ERROR の details から、項目ごとのメッセージを作る */
function fieldErrors(details: unknown[]): Record<string, string> {
  const messages: Record<string, string> = {
    name: NAME_MESSAGE,
    email: EMAIL_MESSAGE,
    role: ROLE_MESSAGE,
  };
  const result: Record<string, string> = {};
  for (const detail of details) {
    if (typeof detail === "object" && detail !== null && "field" in detail) {
      const field = String(detail.field);
      const message = messages[field];
      if (message) result[field] = message;
    }
  }
  return result;
}

const userIdSchema = z.string().regex(USER_ID_PATTERN);

export async function createUser(
  input: unknown,
): Promise<ActionResult<{ userId: string; invitationEmailSent: boolean }>> {
  const parsed = userCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "入力の内容を確かめてください。", code: "VALIDATION_ERROR" };
  }
  const res = await api("/users", {
    method: "POST",
    body: parsed.data,
    withSession: true,
    schema: userMutationSchema,
  });
  redirectIfUnauthenticated(res);
  if (res.ok) {
    revalidatePath("/admin/users");
    return {
      ok: true,
      data: { userId: res.data.user.id, invitationEmailSent: res.data.invitationEmailSent },
    };
  }
  switch (res.code) {
    case "EMAIL_ALREADY_USED":
      return { ok: false, code: res.code, message: EMAIL_USED, fieldErrors: { email: EMAIL_USED } };
    case "VALIDATION_ERROR":
      return {
        ok: false,
        code: res.code,
        message: "入力の内容を確かめてください。",
        fieldErrors: fieldErrors(res.details),
      };
    default:
      return { ok: false, message: "登録できませんでした。時間をおいて、もう一度お試しください。" };
  }
}

const UPDATE_MESSAGES: Record<string, string> = {
  EMAIL_ALREADY_USED: EMAIL_USED,
  SELF_MODIFICATION_FORBIDDEN:
    "自分自身のロールの変更や無効化はできません。別の管理者に依頼してください。",
  INVALID_STATUS_TRANSITION:
    "この状態には変更できません。画面を再読み込みして、最新の状態を確かめてください。",
  NOT_FOUND: "ユーザーが見つかりません。一覧から選び直してください。",
};

export async function updateUser(
  userId: unknown,
  input: unknown,
): Promise<ActionResult<{ user: AdminUser; invitationEmailSent: boolean }>> {
  const id = userIdSchema.safeParse(userId);
  const parsed = userUpdateSchema.safeParse(input);
  if (!id.success || !parsed.success) {
    return { ok: false, message: "入力の内容を確かめてください。", code: "VALIDATION_ERROR" };
  }
  const res = await api(`/users/${id.data}`, {
    method: "PATCH",
    body: parsed.data,
    withSession: true,
    schema: userMutationSchema,
  });
  redirectIfUnauthenticated(res);
  if (res.ok) {
    revalidatePath("/admin/users");
    return { ok: true, data: res.data };
  }
  if (res.code === "VALIDATION_ERROR") {
    return {
      ok: false,
      code: res.code,
      message: "入力の内容を確かめてください。",
      fieldErrors: fieldErrors(res.details),
    };
  }
  const message = UPDATE_MESSAGES[res.code];
  return message
    ? {
        ok: false,
        code: res.code,
        message,
        ...(res.code === "EMAIL_ALREADY_USED" ? { fieldErrors: { email: EMAIL_USED } } : {}),
      }
    : { ok: false, message: "保存できませんでした。時間をおいて、もう一度お試しください。" };
}

export async function resendInvitation(userId: unknown): Promise<ActionResult> {
  const id = userIdSchema.safeParse(userId);
  if (!id.success) return { ok: false, message: UPDATE_MESSAGES.NOT_FOUND ?? "" };
  const res = await api(`/users/${id.data}/invitations`, {
    method: "POST",
    withSession: true,
    schema: invitationSchema,
  });
  redirectIfUnauthenticated(res);
  if (res.ok) return { ok: true, data: undefined };
  switch (res.code) {
    case "USER_NOT_INVITED":
      return {
        ok: false,
        code: res.code,
        message:
          "このユーザーは招待中ではないため、招待を再送できません。画面を再読み込みしてください。",
      };
    case "NOT_FOUND":
      return { ok: false, code: res.code, message: UPDATE_MESSAGES.NOT_FOUND ?? "" };
    default:
      return {
        ok: false,
        message: "保存できませんでした。時間をおいて、もう一度お試しください。",
      };
  }
}
