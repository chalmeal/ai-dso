// パスワード再設定・初回パスワード設定の Server Action の共通の処理。
import "server-only";
import type { ActionResult } from "@/lib/action-result";
import { emailErrorFromDetails, passwordErrorFromDetails } from "@/lib/messages";
import { EMAIL_FORMAT_MESSAGE, emailSchema, tokenPasswordSchema } from "@/lib/password-schema";
import { api } from "@/lib/session";

interface Options {
  path: "/password-resets" | "/invitation-acceptances";
  /** API のボディのパスワードの項目名 */
  passwordField: "newPassword" | "password";
  tokenInvalidMessage: string;
  /** true なら、メールアドレスも送る（初回パスワード設定。backend が招待されたユーザーのものと照合する） */
  withEmail?: boolean;
}

/** 成功したら ok: true を返す（画面の移動は呼び出し元で行う） */
export async function submitTokenPassword(input: unknown, options: Options): Promise<ActionResult> {
  const parsed = tokenPasswordSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, code: "TOKEN_INVALID", message: options.tokenInvalidMessage };
  let email: string | undefined;
  if (options.withEmail) {
    const checked = emailSchema.safeParse(parsed.data.email ?? "");
    if (!checked.success) {
      return {
        ok: false,
        message: EMAIL_FORMAT_MESSAGE,
        fieldErrors: { email: EMAIL_FORMAT_MESSAGE },
      };
    }
    email = checked.data;
  }
  const res = await api(options.path, {
    method: "POST",
    body: {
      token: parsed.data.token,
      ...(email !== undefined ? { email } : {}),
      [options.passwordField]: parsed.data.password,
    },
  });
  if (res.ok) return { ok: true, data: undefined };
  switch (res.code) {
    case "TOKEN_INVALID":
      return { ok: false, code: "TOKEN_INVALID", message: options.tokenInvalidMessage };
    case "VALIDATION_ERROR": {
      const emailMessage = options.withEmail ? emailErrorFromDetails(res.details) : undefined;
      if (emailMessage) {
        return { ok: false, message: emailMessage, fieldErrors: { email: emailMessage } };
      }
      const message = passwordErrorFromDetails(res.details, options.passwordField);
      return message
        ? { ok: false, message, fieldErrors: { password: message } }
        : { ok: false, message: "入力内容を確かめてください。" };
    }
    case "RATE_LIMITED":
      return {
        ok: false,
        message: "試行が多すぎます。しばらく待ってから、もう一度お試しください。",
      };
    default:
      return { ok: false, message: "設定できませんでした。時間をおいて、もう一度お試しください。" };
  }
}
