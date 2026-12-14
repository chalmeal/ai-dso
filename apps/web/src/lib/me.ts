// ログイン中のユーザーの情報（GET /me）。設計書: docs/spec/api/me/get-me.md
import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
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

/**
 * セッションの Cookie で GET /me を呼ぶ。Cookie がなければ backend を呼ばない。
 * 共通レイアウトと画面の両方から呼ぶため、1 回のリクエストの中では結果を使い回す（React の cache）。
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  if (!(await getSessionToken())) return { status: "unauthenticated" };
  const res = await api("/me", { withSession: true, schema: meSchema });
  if (res.ok) return { status: "ok", me: res.data };
  if (res.status === 401) return { status: "unauthenticated" };
  return { status: "error" };
});

/** ログイン中のユーザー。セッションがない・401 ならログイン画面に移動する（Cookie は /session/expired で消す） */
export async function requireCurrentUser(): Promise<
  Exclude<CurrentUser, { status: "unauthenticated" }>
> {
  const current = await getCurrentUser();
  if (current.status === "unauthenticated") redirect("/session/expired");
  return current;
}

/** Server Action で backend が 401 を返したら、ログイン画面に移動する */
export function redirectIfUnauthenticated(res: { ok: boolean; status: number }): void {
  if (!res.ok && res.status === 401) redirect("/session/expired");
}
