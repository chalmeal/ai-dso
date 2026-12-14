// 初回パスワード設定の画面。設計書: docs/spec/screen/password-setup.md
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TokenPasswordForm } from "@/components/token-password-form";
import { acceptInvitation } from "./actions";

export default function PasswordSetupPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>初回パスワード設定</CardTitle>
        <CardDescription>ようこそ。ログインに使うパスワードを設定してください。</CardDescription>
      </CardHeader>
      <CardContent>
        <TokenPasswordForm
          action={acceptInvitation}
          passwordLabel="パスワード"
          withEmail
          missingTokenMessage="リンクが正しくありません。招待メールのリンクをもう一度開いてください。"
        />
      </CardContent>
    </Card>
  );
}
