// 管理者設定の画面に共通するレイアウト（画面の中のメニューと本体）。設計書: docs/spec/screen/layout.md
// normal が開いたときは 404 の画面を表示する（画面があることも見せない）。権限の確認は backend の API でも行う。
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requireCurrentUser } from "@/lib/me";
import { AdminNav } from "./admin-nav";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const current = await requireCurrentUser();
  // 取得に失敗したとき（status: error）は、共通レイアウトがエラーを表示する
  if (current.status === "ok" && current.me.role !== "admin") notFound();
  return (
    <div className="flex flex-col gap-6 md:flex-row">
      <AdminNav />
      <div className="flex min-w-0 flex-1 flex-col gap-6">{children}</div>
    </div>
  );
}
