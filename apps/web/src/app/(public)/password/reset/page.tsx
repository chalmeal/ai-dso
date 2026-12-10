// パスワード再設定の画面。設計書: docs/spec/screen/password-reset.md
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TokenPasswordForm } from "@/components/token-password-form";
import { resetPassword } from "./actions";

export default function PasswordResetPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>パスワード再設定</CardTitle>
      </CardHeader>
      <CardContent>
        <TokenPasswordForm
          action={resetPassword}
          passwordLabel="新しいパスワード"
          missingTokenMessage="リンクが正しくありません。メールのリンクをもう一度開くか、パスワード再発行をもう一度申請してください。"
          recovery={
            <Link href="/password/forgot" className="text-sm underline underline-offset-4">
              もう一度申請する
            </Link>
          }
        />
      </CardContent>
    </Card>
  );
}
