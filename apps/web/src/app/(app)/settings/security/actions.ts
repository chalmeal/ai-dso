"use server";

// 個人設定 > セキュリティの操作。設計書: docs/spec/screen/settings-security.md
// API は本人のデータだけを対象にする（ユーザー ID を送らない）。
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { redirectIfUnauthenticated } from "@/lib/me";
import { passwordErrorFromDetails } from "@/lib/messages";
import { currentPasswordSchema, mfaCodeSchema } from "@/lib/profile-schema";
import { api } from "@/lib/session";

const FAILED = "処理できませんでした。時間をおいて、もう一度お試しください。";
const CURRENT_PASSWORD_INCORRECT = "現在のパスワードが正しくありません。入力し直してください。";
const RATE_LIMITED = "試行が多すぎます。しばらく待ってから、もう一度お試しください。";
const MFA_LOCKED = "多要素認証はすべての利用者に必須のため、切り替えられません。";

/** どの操作でも同じ意味になるエラーコードのメッセージ */
function commonMessage(code: string): string {
  switch (code) {
    case "RATE_LIMITED":
      return RATE_LIMITED;
    case "MFA_SETTING_LOCKED":
      return MFA_LOCKED;
    default:
      return FAILED;
  }
}

const changePasswordSchema = z.object({
  currentPassword: currentPasswordSchema,
  newPassword: z.string().min(1).max(1024),
});

export async function changePassword(input: unknown): Promise<ActionResult> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "入力内容を確かめてください。" };
  const res = await api("/me/password", { method: "PUT", body: parsed.data, withSession: true });
  redirectIfUnauthenticated(res);
  if (res.ok) return { ok: true, data: undefined };
  switch (res.code) {
    case "CURRENT_PASSWORD_INCORRECT":
      return {
        ok: false,
        message: CURRENT_PASSWORD_INCORRECT,
        fieldErrors: { currentPassword: CURRENT_PASSWORD_INCORRECT },
      };
    case "VALIDATION_ERROR": {
      const sameAsCurrent = res.details.some(
        (detail) =>
          typeof detail === "object" &&
          detail !== null &&
          "reason" in detail &&
          detail.reason === "same_as_current",
      );
      const message = sameAsCurrent
        ? "現在のパスワードと違うパスワードを入力してください。"
        : (passwordErrorFromDetails(res.details, "newPassword") ?? "入力内容を確かめてください。");
      return { ok: false, message, fieldErrors: { newPassword: message } };
    }
    default:
      return { ok: false, message: commonMessage(res.code) };
  }
}

const mfaCodeResponseSchema = z.object({
  codeExpiresAt: z.iso.datetime(),
  remainingResends: z.number().int().min(0),
});

export async function sendMfaCode(): Promise<ActionResult<{ remainingResends: number }>> {
  const res = await api("/me/mfa-codes", {
    method: "POST",
    withSession: true,
    schema: mfaCodeResponseSchema,
  });
  redirectIfUnauthenticated(res);
  if (res.ok) return { ok: true, data: { remainingResends: res.data.remainingResends } };
  switch (res.code) {
    case "MFA_RESEND_LIMIT_EXCEEDED":
      return {
        ok: false,
        code: res.code,
        message:
          "再送の上限に達しました。しばらくしてから、もう一度トグルをオンにするところからやり直してください。",
      };
    case "CONFLICT":
      return { ok: false, message: "多要素認証はすでに有効です。画面を再読み込みしてください。" };
    default:
      return { ok: false, message: commonMessage(res.code) };
  }
}

export async function enableMfa(code: unknown): Promise<ActionResult> {
  const parsed = mfaCodeSchema.safeParse(code);
  if (!parsed.success) return { ok: false, message: "6 桁の数字を入力してください。" };
  const res = await api("/me/mfa", {
    method: "PUT",
    body: { enabled: true, code: parsed.data },
    withSession: true,
  });
  redirectIfUnauthenticated(res);
  if (res.ok) return { ok: true, data: undefined };
  switch (res.code) {
    case "MFA_CODE_INVALID":
      return {
        ok: false,
        message:
          "確認コードが正しくないか、有効期限が切れています。メールを確かめて入力し直すか、コードを再送してください。",
      };
    case "CONFLICT":
      return { ok: false, message: "多要素認証はすでに有効です。画面を再読み込みしてください。" };
    default:
      return { ok: false, message: commonMessage(res.code) };
  }
}

export async function disableMfa(currentPassword: unknown): Promise<ActionResult> {
  const parsed = currentPasswordSchema.safeParse(currentPassword);
  if (!parsed.success) return { ok: false, message: "現在のパスワードを入力してください。" };
  const res = await api("/me/mfa", {
    method: "PUT",
    body: { enabled: false, currentPassword: parsed.data },
    withSession: true,
  });
  redirectIfUnauthenticated(res);
  if (res.ok) return { ok: true, data: undefined };
  switch (res.code) {
    case "CURRENT_PASSWORD_INCORRECT":
      return { ok: false, message: CURRENT_PASSWORD_INCORRECT };
    case "CONFLICT":
      return { ok: false, message: "多要素認証はすでに無効です。画面を再読み込みしてください。" };
    default:
      return { ok: false, message: commonMessage(res.code) };
  }
}
