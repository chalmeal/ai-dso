"use server";

// ログイン画面の操作。設計書: docs/spec/screen/login.md
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { api, clearMfaCookies, setMfaCookies, setSessionCookie } from "@/lib/session";
import { loginSchema } from "./schema";

const loginResponseSchema = z.discriminatedUnion("mfaRequired", [
  z.object({
    mfaRequired: z.literal(true),
    challengeToken: z.string().min(1),
    challengeExpiresAt: z.iso.datetime(),
    maskedEmail: z.string(),
  }),
  z.object({
    mfaRequired: z.literal(false),
    sessionToken: z.string().min(1),
    sessionExpiresAt: z.iso.datetime(),
  }),
]);

export async function login(input: unknown): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "入力内容を確かめてください。" };

  const res = await api("/sessions", {
    method: "POST",
    body: parsed.data,
    schema: loginResponseSchema,
  });
  if (!res.ok) {
    switch (res.code) {
      case "UNAUTHENTICATED":
        return {
          ok: false,
          message: "メールアドレスまたはパスワードが正しくありません。入力内容を確かめてください。",
        };
      case "RATE_LIMITED":
        return {
          ok: false,
          message: "ログインの試行が多すぎます。しばらく待ってから、もう一度お試しください。",
        };
      case "VALIDATION_ERROR":
        return { ok: false, message: "入力内容を確かめてください。" };
      default:
        return {
          ok: false,
          message: "ログインできませんでした。時間をおいて、もう一度お試しください。",
        };
    }
  }

  if (res.data.mfaRequired) {
    await setMfaCookies(
      res.data.challengeToken,
      res.data.maskedEmail,
      new Date(res.data.challengeExpiresAt),
    );
    redirect("/login/mfa");
  }
  await clearMfaCookies();
  await setSessionCookie(res.data.sessionToken, new Date(res.data.sessionExpiresAt));
  redirect("/dashboard");
}
