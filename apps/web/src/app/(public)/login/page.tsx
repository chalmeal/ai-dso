// ログイン画面。設計書: docs/spec/screen/login.md
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormMessage } from "@/components/form-message";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/me";
import { loginReasonMessages, parseLoginReason } from "@/lib/messages";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // ログイン中に開いたときは、ダッシュボードに移動する
  if ((await getCurrentUser()).status === "ok") redirect("/dashboard");
  const reason = parseLoginReason((await searchParams).reason);
  const message = reason ? loginReasonMessages[reason] : undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle>ログイン</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {message && <FormMessage type={message.type} text={message.text} />}
        <LoginForm />
        <Link href="/password/forgot" className="text-sm underline underline-offset-4">
          パスワードを忘れた方
        </Link>
      </CardContent>
    </Card>
  );
}
