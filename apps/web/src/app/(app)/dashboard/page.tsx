// ダッシュボード。設計書: docs/spec/screen/dashboard.md
// プロジェクトが業務のカード（件数・お知らせなど）に置き換えて使う前提のひな形。
import Link from "next/link";
import { LocalDateTime } from "@/components/local-date-time";
import { ReleaseLinks } from "@/components/release-links";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { requireCurrentUser } from "@/lib/me";
import { listReleases } from "@/lib/releases";

const LATEST_RELEASES = 3;

export default async function DashboardPage() {
  const current = await requireCurrentUser();
  // 情報を取得できないときのメッセージは共通レイアウトが表示する
  if (current.status !== "ok") return null;
  const { me } = current;
  const releases = (await listReleases()).slice(0, LATEST_RELEASES);

  return (
    <>
      <h1 className="text-2xl font-semibold">ダッシュボード</h1>
      <Card>
        <CardHeader>
          <CardTitle>ようこそ、{me.name} さん</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {me.previousLoginAt ? (
            <p>
              前回のログイン: <LocalDateTime iso={me.previousLoginAt} />
            </p>
          ) : (
            <p>はじめてのログインです</p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>最新のリリース情報</CardTitle>
        </CardHeader>
        <CardContent>
          {releases.length === 0 ? (
            <p className="text-sm text-muted-foreground">リリース情報はありません</p>
          ) : (
            <ReleaseLinks releases={releases} />
          )}
        </CardContent>
        <CardFooter>
          <Link
            href="/settings/releases"
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            リリース情報の一覧へ
          </Link>
        </CardFooter>
      </Card>
    </>
  );
}
