// ログイン中のユーザーの情報（GET /me）。設計書: docs/spec/api/me/get-me.md
import "server-only";
import { z } from "zod";
import { api, getSessionToken } from "@/lib/session";

export const meSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["admin", "normal"]),
  isMfaEnabled: z.boolean(),
  mfaRequired: z.boolean(),
  hasAvatar: z.boolean(),
  avatarUpdatedAt: z.string().nullable(),
  previousLoginAt: z.string().nullable(),
  passwordChangedAt: z.string().nullable(),
});

export type Me = z.infer<typeof meSchema>;

export type CurrentUser =
  { status: "ok"; me: Me } | { status: "unauthenticated" } | { status: "error" };

/** セッションの Cookie で GET /me を呼ぶ。Cookie がなければ backend を呼ばない */
export async function getCurrentUser(): Promise<CurrentUser> {
  if (!(await getSessionToken())) return { status: "unauthenticated" };
  const res = await api("/me", { withSession: true, schema: meSchema });
  if (res.ok) return { status: "ok", me: res.data };
  if (res.status === 401) return { status: "unauthenticated" };
  return { status: "error" };
}
