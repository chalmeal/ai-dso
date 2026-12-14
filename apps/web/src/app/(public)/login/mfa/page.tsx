// 多要素認証の画面。設計書: docs/spec/screen/login-mfa.md
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getMfaPending } from "@/lib/session";
import { MfaForm } from "./mfa-form";

export default async function MfaPage() {
  // 仮トークンの Cookie がなければ、ログイン画面に移動する
  const pending = await getMfaPending();
  if (!pending) redirect("/login");

  return (
    <Card>
      <CardHeader>
        <CardTitle>多要素認証</CardTitle>
        <CardDescription>
          {pending.maskedEmail
            ? `${pending.maskedEmail} に確認コードを送りました。`
            : "確認コードを送りました。"}
          確認コードの有効期限は 10 分です。
        </CardDescription>
      </CardHeader>
      <CardContent>
        <MfaForm />
      </CardContent>
    </Card>
  );
}
