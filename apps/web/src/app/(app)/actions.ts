"use server";

// ログアウト（共通レイアウトのアイコンのメニューから呼ぶ）。設計書: docs/spec/api/auth/delete-current-session.md
// backend の呼び出しに失敗しても、Cookie は消してログイン画面に移動する。
import { redirect } from "next/navigation";
import { api, clearSessionCookie } from "@/lib/session";

export async function logout(): Promise<never> {
  await api("/sessions/current", { method: "DELETE", withSession: true });
  await clearSessionCookie();
  redirect("/login?reason=logged_out");
}
