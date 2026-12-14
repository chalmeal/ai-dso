// 新しいパスワードの入力チェック（画面用）。方針の残り（よく使われるもの・利用者の情報を含むもの）は backend が確かめる。
import { z } from "zod";

const lengthMessage = "パスワードは 12〜128 文字で入力してください。";

/** 文字数は Unicode のコードポイントで数える（backend と同じ） */
const length = (value: string) => [...value].length;

export const EMAIL_FORMAT_MESSAGE = "メールアドレスを正しい形式で入力してください。";

/** メールアドレス（前後の空白を除いて確かめる） */
export const emailSchema = z.string().trim().max(254).pipe(z.email());

/**
 * パスワードの設定のフォームの入力チェック。
 * requireEmail が true（初回パスワード設定）のときは、メールアドレスも必須にする。
 */
export function newPasswordFormSchema(requireEmail: boolean) {
  return z
    .object({
      email: z.string(),
      password: z
        .string()
        .refine((value) => length(value) >= 12 && length(value) <= 128, { error: lengthMessage }),
      confirmation: z.string(),
    })
    .superRefine((value, ctx) => {
      if (requireEmail && !emailSchema.safeParse(value.email).success) {
        ctx.addIssue({ code: "custom", path: ["email"], message: EMAIL_FORMAT_MESSAGE });
      }
      if (value.password !== value.confirmation) {
        ctx.addIssue({
          code: "custom",
          path: ["confirmation"],
          message: "確認用のパスワードが一致しません。同じパスワードを入力してください。",
        });
      }
    });
}

export type NewPasswordInput = z.infer<ReturnType<typeof newPasswordFormSchema>>;

/** Server Action の入力（トークン、パスワード、初回設定ならメールアドレス。確認用は送らない） */
export const tokenPasswordSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  password: z.string().min(1).max(1024),
  email: z.string().max(1024).optional(),
});
