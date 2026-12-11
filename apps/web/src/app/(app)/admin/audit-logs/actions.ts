"use server";

// 管理者設定 > 監査ログの操作。設計書: docs/spec/screen/audit-log-list.md
// 権限の確認は backend が行う（normal が呼んでも 403 になる）。
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { userListSchema } from "@/lib/admin/schemas";
import { redirectIfUnauthenticated } from "@/lib/me";
import { api } from "@/lib/session";

/** 監査ログの操作者の候補（ユーザー名・メールアドレスで検索。最大 20 件） */
export async function searchActors(
  query: unknown,
): Promise<ActionResult<{ id: string; name: string; email: string }[]>> {
  const q = z.string().trim().min(1).max(254).safeParse(query);
  if (!q.success) return { ok: true, data: [] };
  const params = new URLSearchParams({ q: q.data, perPage: "20", sort: "name" });
  const res = await api(`/users?${params.toString()}`, {
    withSession: true,
    schema: userListSchema,
  });
  redirectIfUnauthenticated(res);
  if (!res.ok) return { ok: false, message: "候補を取得できませんでした。" };
  return {
    ok: true,
    data: res.data.items.map((u) => ({ id: u.id, name: u.name, email: u.email })),
  };
}
