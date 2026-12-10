// パスワード再発行の申請の画面。設計書: docs/spec/screen/password-forgot.md
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/me";
import { ForgotForm } from "./forgot-form";

export default async function PasswordForgotPage() {
  // ログイン中に開いたときは、ダッシュボードに移動する
  if ((await getCurrentUser()).status === "ok") redirect("/dashboard");
  return (
    <Card>
      <CardHeader>
        <CardTitle>パスワード再発行</CardTitle>
        <CardDescription>
          登録しているメールアドレスを入力してください。パスワードを再設定するためのリンクを送ります。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ForgotForm />
        <Link href="/login" className="text-sm underline underline-offset-4">
          ログイン画面に戻る
        </Link>
      </CardContent>
    </Card>
  );
}
