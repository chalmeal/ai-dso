// ログインの入力チェック。画面（react-hook-form）と Server Action の両方で使う。
// パスワードの長さの下限は確かめない（方針を変える前に設定したパスワードでもログインできるようにするため）。
import { z } from "zod";

export const loginSchema = z.object({
  email: z.email({ error: "メールアドレスを正しい形式で入力してください。" }).max(254, {
    error: "メールアドレスを正しい形式で入力してください。",
  }),
  password: z
    .string()
    .min(1, { error: "パスワードを入力してください。" })
    .max(128, { error: "パスワードは 128 文字以内で入力してください。" }),
});

export type LoginInput = z.infer<typeof loginSchema>;
