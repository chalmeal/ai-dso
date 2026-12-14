import { z } from "zod";

const message = "メールアドレスを正しい形式で入力してください。";

export const forgotSchema = z.object({
  email: z.email({ error: message }).max(254, { error: message }),
});

export type ForgotInput = z.infer<typeof forgotSchema>;
