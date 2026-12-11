"use client";

// 一覧の下のページングと表示件数。条件は URL のクエリに入れる（ページ・件数以外の条件は保つ）。
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PER_PAGE_OPTIONS } from "@/lib/admin/labels";
import { pageWindow } from "@/lib/admin/list-query";

export function ListPagination({
  page,
  perPage,
  totalCount,
}: {
  page: number;
  perPage: number;
  totalCount: number;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const lastPage = Math.max(1, Math.ceil(totalCount / perPage));
  const first = totalCount === 0 ? 0 : (page - 1) * perPage + 1;
  const last = Math.min(page * perPage, totalCount);

  const hrefFor = (changes: Record<string, string>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) next.set(key, value);
    return `${pathname}?${next.toString()}`;
  };

  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
      <p className="text-sm text-muted-foreground">
        全 {totalCount} 件{totalCount > 0 && `中 ${first}〜${last} 件を表示`}
      </p>
      {lastPage > 1 && (
        <Pagination className="mx-0 w-auto">
          <PaginationContent>
            {page > 1 && (
              <PaginationItem>
                <PaginationPrevious href={hrefFor({ page: String(page - 1) })} />
              </PaginationItem>
            )}
            {pageWindow(page, lastPage).map((n, i) =>
              n === "gap" ? (
                <PaginationItem key={`gap-${i}`}>
                  <PaginationEllipsis />
                </PaginationItem>
              ) : (
                <PaginationItem key={n}>
                  <PaginationLink href={hrefFor({ page: String(n) })} isActive={n === page}>
                    {n}
                  </PaginationLink>
                </PaginationItem>
              ),
            )}
            {page < lastPage && (
              <PaginationItem>
                <PaginationNext href={hrefFor({ page: String(page + 1) })} />
              </PaginationItem>
            )}
          </PaginationContent>
        </Pagination>
      )}
      <div className="flex items-center gap-2 text-sm">
        <span id="per-page-label" className="text-muted-foreground">
          表示件数
        </span>
        <Select
          value={String(perPage)}
          onValueChange={(value) => router.push(hrefFor({ perPage: value, page: "1" }))}
        >
          <SelectTrigger aria-labelledby="per-page-label" className="w-20">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PER_PAGE_OPTIONS.map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
