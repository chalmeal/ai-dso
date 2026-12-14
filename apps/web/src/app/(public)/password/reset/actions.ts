"use server";

// パスワード再設定の画面の操作。設計書: docs/spec/screen/password-reset.md
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { submitTokenPassword } from "@/lib/token-password-action";

export async function resetPassword(input: unknown): Promise<ActionResult> {
  const result = await submitTokenPassword(input, {
    path: "/password-resets",
    passwordField: "newPassword",
    tokenInvalidMessage:
      "リンクの有効期限が切れているか、すでに使われています。パスワード再発行をもう一度申請してください。",
  });
  if (!result.ok) return result;
  // 自動ではログインさせない
  redirect("/login?reason=password_reset");
}
