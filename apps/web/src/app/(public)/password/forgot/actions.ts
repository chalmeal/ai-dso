"use server";

// パスワード再発行の申請の画面の操作。設計書: docs/spec/screen/password-forgot.md
import type { ActionResult } from "@/lib/action-result";
import { api } from "@/lib/session";
import { forgotSchema } from "./schema";

export async function requestPasswordReset(input: unknown): Promise<ActionResult> {
  const parsed = forgotSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "メールアドレスを正しい形式で入力してください。" };
  }
  const res = await api("/password-reset-requests", { method: "POST", body: parsed.data });
  if (res.ok) return { ok: true, data: undefined };
  switch (res.code) {
    case "RATE_LIMITED":
      return {
        ok: false,
        message: "申請が多すぎます。しばらく待ってから、もう一度お試しください。",
      };
    case "VALIDATION_ERROR":
      return { ok: false, message: "メールアドレスを正しい形式で入力してください。" };
    default:
      return { ok: false, message: "申請できませんでした。時間をおいて、もう一度お試しください。" };
  }
}
