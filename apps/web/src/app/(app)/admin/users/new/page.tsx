// 管理者設定 > ユーザー（登録）。設計書: docs/spec/screen/user-create.md
import type { Metadata } from "next";
import { UserCreateForm } from "./user-create-form";

export const metadata: Metadata = { title: "ユーザーの登録" };

export default function NewUserPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">ユーザーの登録</h1>
      <UserCreateForm />
    </>
  );
}
