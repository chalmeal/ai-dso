"use server";

// 初回パスワード設定の画面の操作。設計書: docs/spec/screen/password-setup.md
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { submitTokenPassword } from "@/lib/token-password-action";

export async function acceptInvitation(input: unknown): Promise<ActionResult> {
  const result = await submitTokenPassword(input, {
    path: "/invitation-acceptances",
    passwordField: "password",
    withEmail: true,
    tokenInvalidMessage:
      "招待のリンクの有効期限が切れているか、すでに使われています。管理者に招待の再送を依頼してください。",
  });
  if (!result.ok) return result;
  // 自動ではログインさせない
  redirect("/login?reason=password_set");
}
