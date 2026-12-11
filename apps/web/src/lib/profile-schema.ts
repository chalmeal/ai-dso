// 個人設定の入力チェック（画面と Server Action で使う。backend でも確かめる）。
import { z } from "zod";

export const NAME_MESSAGE = "ユーザー名を 1〜50 文字で入力してください。";

/** ユーザー名: 前後の空白を除いて 1〜50 文字、制御文字を含まない（backend と同じ） */
export const nameSchema = z
  .string()
  .trim()
  .min(1, NAME_MESSAGE)
  .max(50, NAME_MESSAGE)
  .refine((value) => !/\p{Cc}/u.test(value), NAME_MESSAGE);

export const profileFormSchema = z.object({ name: nameSchema });
export type ProfileInput = z.infer<typeof profileFormSchema>;

/** 確認コード（6 桁の数字） */
export const mfaCodeSchema = z.string().regex(/^[0-9]{6}$/);

/** 現在のパスワード（1〜128 文字） */
export const currentPasswordSchema = z.string().min(1).max(128);
