// 管理者設定 > ユーザー（編集）。設計書: docs/spec/screen/user-edit.md
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FormMessage } from "@/components/form-message";
import { adminUserSchema } from "@/lib/admin/schemas";
import { redirectIfUnauthenticated, requireCurrentUser } from "@/lib/me";
import { api } from "@/lib/session";
import { USER_ID_PATTERN } from "@/lib/user-id";
import { UserEditForm } from "./user-edit-form";

export const metadata: Metadata = { title: "ユーザーの編集" };

export default async function EditUserPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!USER_ID_PATTERN.test(userId)) notFound();
  const res = await api(`/users/${userId}`, { withSession: true, schema: adminUserSchema });
  redirectIfUnauthenticated(res);
  if (!res.ok && res.status === 404) notFound();
  const current = await requireCurrentUser();
  const meId = current.status === "ok" ? current.me.id : undefined;

  return (
    <>
      <h1 className="text-2xl font-semibold">ユーザーの編集</h1>
      {res.ok ? (
        // 保存のあとに最新の値で作り直す（更新日時が変わる）
        <UserEditForm key={res.data.updatedAt} user={res.data} isSelf={res.data.id === meId} />
      ) : (
        <FormMessage
          type="error"
          text="情報を取得できませんでした。画面を再読み込みしてください。"
        />
      )}
    </>
  );
}
