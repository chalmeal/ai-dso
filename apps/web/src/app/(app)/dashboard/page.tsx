// ダッシュボード（第 1 段階の仮の画面）。ユーザー名とログアウトのボタンだけを表示する。
// 共通レイアウト（トップバー・サイドバー）とカードは第 2 段階で作る。設計書: docs/spec/screen/dashboard.md
import { redirect } from "next/navigation";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getConfig } from "@/config";
import { getCurrentUser } from "@/lib/me";
import { logout } from "./actions";

export default async function DashboardPage() {
  const current = await getCurrentUser();
  if (current.status === "unauthenticated") redirect("/session/expired");

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <p className="text-lg font-semibold">{getConfig().APP_NAME}</p>
        <form action={logout}>
          <Button type="submit" variant="outline">
            ログアウト
          </Button>
        </form>
      </header>
      {current.status === "ok" ? (
        <Card>
          <CardHeader>
            <CardTitle>ようこそ、{current.me.name} さん</CardTitle>
          </CardHeader>
          <CardContent>ダッシュボード（仮）</CardContent>
        </Card>
      ) : (
        <FormMessage
          type="error"
          text="情報を取得できませんでした。画面を再読み込みしてください。"
        />
      )}
    </main>
  );
}
