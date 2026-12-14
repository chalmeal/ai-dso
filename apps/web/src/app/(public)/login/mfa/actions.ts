"use server";

// 多要素認証の画面の操作。設計書: docs/spec/screen/login-mfa.md
// 仮トークンは Cookie から読んで API のボディに入れる。画面の JavaScript には渡さない。
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { api, clearMfaCookies, getMfaPending, setSessionCookie } from "@/lib/session";

const codeSchema = z.string().regex(/^[0-9]{6}$/);

const verificationResponseSchema = z.object({
  sessionToken: z.string().min(1),
  sessionExpiresAt: z.iso.datetime(),
});

const resendResponseSchema = z.object({
  codeExpiresAt: z.iso.datetime(),
  remainingResends: z.number().int().min(0),
});

async function restartLogin(): Promise<never> {
  await clearMfaCookies();
  redirect("/login?reason=mfa_invalid");
}

function remainingAttempts(details: unknown[]): number | undefined {
  const first = details[0];
  if (typeof first === "object" && first !== null && "remainingAttempts" in first) {
    const value = first.remainingAttempts;
    if (typeof value === "number") return value;
  }
  return undefined;
}

export async function verifyMfaCode(code: unknown): Promise<ActionResult> {
  const parsed = codeSchema.safeParse(code);
  if (!parsed.success) return { ok: false, message: "6 桁の数字を入力してください。" };
  const pending = await getMfaPending();
  if (!pending) return restartLogin();

  const res = await api("/mfa-verifications", {
    method: "POST",
    body: { challengeToken: pending.challengeToken, code: parsed.data },
    schema: verificationResponseSchema,
  });
  if (!res.ok) {
    switch (res.code) {
      case "MFA_CHALLENGE_INVALID":
        return restartLogin();
      case "MFA_CODE_INVALID": {
        const remaining = remainingAttempts(res.details);
        return {
          ok: false,
          message: `確認コードが正しくないか、有効期限が切れています。メールを確かめて入力し直すか、コードを再送してください。${
            remaining !== undefined ? `（あと ${remaining} 回入力できます）` : ""
          }`,
        };
      }
      case "RATE_LIMITED":
        return {
          ok: false,
          message: "試行が多すぎます。しばらく待ってから、もう一度お試しください。",
        };
      case "VALIDATION_ERROR":
        return { ok: false, message: "6 桁の数字を入力してください。" };
      default:
        return {
          ok: false,
          message: "確認できませんでした。時間をおいて、もう一度お試しください。",
        };
    }
  }
  await clearMfaCookies();
  await setSessionCookie(res.data.sessionToken, new Date(res.data.sessionExpiresAt));
  redirect("/dashboard");
}

export async function resendMfaCode(): Promise<ActionResult<{ remainingResends: number }>> {
  const pending = await getMfaPending();
  if (!pending) return restartLogin();
  const res = await api("/mfa-codes", {
    method: "POST",
    body: { challengeToken: pending.challengeToken },
    schema: resendResponseSchema,
  });
  if (!res.ok) {
    switch (res.code) {
      case "MFA_CHALLENGE_INVALID":
        return restartLogin();
      case "MFA_RESEND_LIMIT_EXCEEDED":
        return {
          ok: false,
          message:
            "再送の上限に達しました。メールが届かない場合は、もう一度ログインからやり直してください。",
        };
      case "RATE_LIMITED":
        return {
          ok: false,
          message: "試行が多すぎます。しばらく待ってから、もう一度お試しください。",
        };
      default:
        return {
          ok: false,
          message: "確認できませんでした。時間をおいて、もう一度お試しください。",
        };
    }
  }
  return { ok: true, data: { remainingResends: res.data.remainingResends } };
}

export async function backToLogin(): Promise<never> {
  await clearMfaCookies();
  redirect("/login");
}
