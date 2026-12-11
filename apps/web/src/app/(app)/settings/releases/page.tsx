// 個人設定 > リリース情報（一覧）。設計書: docs/spec/screen/release-list.md
import { ReleaseLinks } from "@/components/release-links";
import { Card, CardContent } from "@/components/ui/card";
import { listReleases } from "@/lib/releases";

export default async function ReleasesPage() {
  const releases = await listReleases();
  return (
    <>
      <h1 className="text-2xl font-semibold">リリース情報</h1>
      <Card>
        <CardContent>
          {releases.length === 0 ? (
            <p className="text-sm text-muted-foreground">リリース情報はありません</p>
          ) : (
            <ReleaseLinks releases={releases} />
          )}
        </CardContent>
      </Card>
    </>
  );
}
