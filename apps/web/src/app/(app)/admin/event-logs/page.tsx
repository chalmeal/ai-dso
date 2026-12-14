// 管理者設定 > イベントログ。設計書: docs/spec/screen/event-log-list.md
import type { Metadata } from "next";
import { ListPagination } from "@/components/admin/list-pagination";
import { FormMessage } from "@/components/form-message";
import {
  EVENT_QUERY_KEYS,
  pickQuery,
  toQueryString,
  type SearchParams,
} from "@/lib/admin/list-query";
import { PERIOD_MESSAGE } from "@/lib/admin/period";
import { eventLogListSchema } from "@/lib/admin/schemas";
import { redirectIfUnauthenticated } from "@/lib/me";
import { api } from "@/lib/session";
import { EventLogFilter } from "./event-log-filter";
import { EventLogTable } from "./event-log-table";

export const metadata: Metadata = { title: "イベントログ" };

export default async function EventLogsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = pickQuery(await searchParams, EVENT_QUERY_KEYS);
  const res = await api(`/event-logs${toQueryString(query)}`, {
    withSession: true,
    schema: eventLogListSchema,
  });
  redirectIfUnauthenticated(res);

  return (
    <>
      <h1 className="text-2xl font-semibold">イベントログ</h1>
      <EventLogFilter
        from={query.from}
        to={query.to}
        eventType={query.eventType ?? ""}
        status={query.status ?? ""}
      />
      {res.ok ? (
        <>
          <EventLogTable logs={res.data.items} now={new Date().toISOString()} />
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
              ? PERIOD_MESSAGE
              : "イベントログを取得できませんでした。画面を再読み込みしてください。"
          }
        />
      )}
    </>
  );
}
