// 個人設定 > リリース情報（詳細）。設計書: docs/spec/screen/release-detail.md
// slug が不正（英小文字・数字・ハイフン・ドット以外を含む）・該当するファイルがないときは 404。
import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/markdown";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate } from "@/lib/datetime";
import { getRelease } from "@/lib/releases";

export default async function ReleaseDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const release = await getRelease(slug);
  if (!release) notFound();

  return (
    <>
      <Link
        href="/settings/releases"
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeftIcon className="size-4" />
        一覧に戻る
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{release.title}</h1>
        <p className="text-sm text-muted-foreground">
          <span className="font-mono">{release.version}</span>
          <span className="ml-3">{formatDate(release.date)}</span>
        </p>
      </div>
      <Card>
        <CardContent>
          <Markdown>{release.body}</Markdown>
        </CardContent>
      </Card>
    </>
  );
}
