// 個人設定 > 基本情報。設計書: docs/spec/screen/settings-profile.md
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireCurrentUser } from "@/lib/me";
import { AvatarForm } from "./avatar-form";
import { ProfileForm } from "./profile-form";

const roleNames = { admin: "管理者", normal: "一般" } as const;

export default async function ProfilePage() {
  const current = await requireCurrentUser();
  if (current.status !== "ok") return null;
  const { me } = current;

  return (
    <>
      <h1 className="text-2xl font-semibold">基本情報</h1>
      <Card>
        <CardHeader>
          <CardTitle>アイコン</CardTitle>
        </CardHeader>
        <CardContent>
          {/* key を変えて、保存・削除のあとに選んだ画像の状態を消す */}
          <AvatarForm
            key={me.avatarUpdatedAt ?? "none"}
            userId={me.id}
            name={me.name}
            avatarUpdatedAt={me.avatarUpdatedAt}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>プロフィール</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <dl className="grid gap-4 text-sm sm:grid-cols-[10rem_1fr]">
            <dt className="text-muted-foreground">ユーザー ID</dt>
            <dd className="font-mono break-all">{me.id}</dd>
            <dt className="text-muted-foreground">メールアドレス</dt>
            <dd>
              <p className="break-all">{me.email}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                メールアドレスの変更は管理者に依頼してください。
              </p>
            </dd>
            <dt className="text-muted-foreground">権限</dt>
            <dd>{roleNames[me.role]}</dd>
          </dl>
          <ProfileForm name={me.name} />
        </CardContent>
      </Card>
    </>
  );
}
