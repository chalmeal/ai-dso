// 管理者設定 > ユーザー（一覧）。設計書: docs/spec/screen/user-list.md
import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ListPagination } from "@/components/admin/list-pagination";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import {
  pickQuery,
  toQueryString,
  USER_QUERY_KEYS,
  type SearchParams,
} from "@/lib/admin/list-query";
import { userListSchema } from "@/lib/admin/schemas";
import { redirectIfUnauthenticated } from "@/lib/me";
import { api } from "@/lib/session";
import { UsersFilter } from "./users-filter";
import { UsersTable } from "./users-table";

export const metadata: Metadata = { title: "ユーザー" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = pickQuery(await searchParams, USER_QUERY_KEYS);
  const res = await api(`/users${toQueryString(query)}`, {
    withSession: true,
    schema: userListSchema,
  });
  redirectIfUnauthenticated(res);

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">ユーザー</h1>
        <Button asChild>
          <Link href="/admin/users/new">
            <PlusIcon />
            登録
          </Link>
        </Button>
      </div>
      <UsersFilter q={query.q ?? ""} role={query.role ?? ""} status={query.status ?? ""} />
      {res.ok ? (
        <>
          <UsersTable users={res.data.items} sort={query.sort ?? "-createdAt"} />
          <ListPagination
            page={res.data.page}
            perPage={res.data.perPage}
            totalCount={res.data.totalCount}
          />
        </>
      ) : (
        <FormMessage
          type="error"
          text={
            res.code === "VALIDATION_ERROR"
              ? "検索の条件が正しくありません。条件を直して、もう一度検索してください。"
              : "一覧を取得できませんでした。画面を再読み込みしてください。"
          }
        />
      )}
    </>
  );
}
