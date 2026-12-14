// リリース情報の行の一覧（ダッシュボードとリリース情報の一覧で使う）。
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { formatDate } from "@/lib/datetime";

export function ReleaseLinks({
  releases,
}: {
  releases: { slug: string; version: string; date: string; title: string }[];
}) {
  return (
    <ul className="divide-y">
      {releases.map((release) => (
        <li key={release.slug}>
          <Link
            href={`/settings/releases/${release.slug}`}
            className="flex items-center gap-3 py-3 text-sm hover:bg-muted/50"
          >
            <span className="w-16 shrink-0 font-mono">{release.version}</span>
            <span className="w-24 shrink-0 text-muted-foreground">{formatDate(release.date)}</span>
            <span className="min-w-0 flex-1 truncate">{release.title}</span>
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
