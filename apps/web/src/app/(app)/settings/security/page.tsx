// 個人設定 > セキュリティ。設計書: docs/spec/screen/settings-security.md
// 「パスワードの変更」「多要素認証」を上のタブで切り替える。
import { LocalDateTime } from "@/components/local-date-time";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireCurrentUser } from "@/lib/me";
import { MfaSection } from "./mfa-section";
import { PasswordForm } from "./password-form";

export default async function SecurityPage() {
  const current = await requireCurrentUser();
  if (current.status !== "ok") return null;
  const { me } = current;

  return (
    <>
      <h1 className="text-2xl font-semibold">セキュリティ</h1>
      <Tabs defaultValue="password" className="flex flex-col gap-4">
        <TabsList variant="line">
          <TabsTrigger value="password">パスワードの変更</TabsTrigger>
          <TabsTrigger value="mfa">多要素認証</TabsTrigger>
        </TabsList>
        <TabsContent value="password">
          <Card>
            <CardHeader>
              <CardTitle>パスワードの変更</CardTitle>
              <CardDescription>
                最終変更日時:{" "}
                {me.passwordChangedAt ? <LocalDateTime iso={me.passwordChangedAt} /> : "－"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PasswordForm />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="mfa">
          <Card>
            <CardHeader>
              <CardTitle>多要素認証</CardTitle>
              <CardDescription>
                ログインのときに、登録しているメールアドレスに届く確認コードの入力を求めます。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MfaSection
                key={String(me.isMfaEnabled)}
                enabled={me.isMfaEnabled}
                required={me.mfaRequired}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
