// 管理者設定 > 監査ログ。設計書: docs/spec/screen/audit-log-list.md
import type { Metadata } from "next";
import { ListPagination } from "@/components/admin/list-pagination";
import { FormMessage } from "@/components/form-message";
import {
  AUDIT_QUERY_KEYS,
  pickQuery,
  toQueryString,
  type SearchParams,
} from "@/lib/admin/list-query";
import { PERIOD_MESSAGE } from "@/lib/admin/period";
import { adminUserSchema, auditLogListSchema } from "@/lib/admin/schemas";
import { redirectIfUnauthenticated } from "@/lib/me";
import { api } from "@/lib/session";
import { USER_ID_PATTERN } from "@/lib/user-id";
import { AuditLogFilter } from "./audit-log-filter";
import { AuditLogTable } from "./audit-log-table";

export const metadata: Metadata = { title: "監査ログ" };

/** 絞り込んでいる操作者の名前（取得できないとき・削除済みのときは undefined） */
async function actorName(actorUserId: string | undefined): Promise<string | undefined> {
  if (!actorUserId || !USER_ID_PATTERN.test(actorUserId)) return undefined;
  const res = await api(`/users/${actorUserId}`, { withSession: true, schema: adminUserSchema });
  return res.ok ? res.data.name : undefined;
}

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = pickQuery(await searchParams, AUDIT_QUERY_KEYS);
  const [res, selectedActorName] = await Promise.all([
    api(`/audit-logs${toQueryString(query)}`, { withSession: true, schema: auditLogListSchema }),
    actorName(query.actorUserId),
  ]);
  redirectIfUnauthenticated(res);

  return (
    <>
      <h1 className="text-2xl font-semibold">監査ログ</h1>
      <AuditLogFilter
        from={query.from}
        to={query.to}
        actor={
          query.actorUserId
            ? { id: query.actorUserId, name: selectedActorName ?? query.actorUserId }
            : undefined
        }
        action={query.action ?? ""}
        result={query.result ?? ""}
      />
      {res.ok ? (
        <>
          <AuditLogTable logs={res.data.items} />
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
              : "監査ログを取得できませんでした。画面を再読み込みしてください。"
          }
        />
      )}
    </>
  );
}
