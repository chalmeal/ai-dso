// 管理者設定 > ユーザー（登録）。設計書: docs/spec/screen/user-create.md、docs/spec/screen/user-import.md
// 「個別」と「CSV」をタブで切り替える。
import type { Metadata } from "next";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserCreateForm } from "./user-create-form";
import { UserImportForm } from "./user-import-form";

export const metadata: Metadata = { title: "ユーザー登録" };

export default function NewUserPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">ユーザー登録</h1>
      <Tabs defaultValue="single" className="flex flex-col gap-4">
        <TabsList variant="line">
          <TabsTrigger value="single">個別</TabsTrigger>
          <TabsTrigger value="csv">CSV</TabsTrigger>
        </TabsList>
        <TabsContent value="single">
          <UserCreateForm />
        </TabsContent>
        <TabsContent value="csv">
          <UserImportForm />
        </TabsContent>
      </Tabs>
    </>
  );
}
