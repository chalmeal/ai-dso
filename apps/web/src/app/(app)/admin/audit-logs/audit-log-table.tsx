"use client";

// 監査ログの一覧の表と詳細（Dialog）。日時の新しい順で固定（並び替えはしない）。
import type { ColumnDef } from "@tanstack/react-table";
import { useState } from "react";
import { DataTable } from "@/components/admin/data-table";
import { DetailText } from "@/components/admin/detail-text";
import { ResultBadge } from "@/components/admin/status-badge";
import { LocalDateTime } from "@/components/local-date-time";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { UserAvatar } from "@/components/user-avatar";
import { AUDIT_ACTION_LABELS, labelOf, targetText } from "@/lib/admin/labels";
import type { AuditLog } from "@/lib/admin/schemas";

/** 監査ログの API はアイコンの更新日時を返さないため、キャッシュの区別には固定の値を使う */
const AVATAR_VERSION = "audit";

export function AuditLogTable({ logs }: { logs: AuditLog[] }) {
  const [selected, setSelected] = useState<AuditLog>();
  const columns: ColumnDef<AuditLog>[] = [
    {
      accessorKey: "createdAt",
      header: "日時",
      cell: ({ row }) => <LocalDateTime iso={row.original.createdAt} />,
    },
    {
      id: "actor",
      header: "操作者",
      cell: ({ row }) => {
        const actor = row.original.actor;
        if (!actor) return "—";
        return (
          <span className="flex items-center gap-2">
            <UserAvatar
              userId={actor.id}
              name={actor.name}
              avatarUpdatedAt={actor.hasAvatar ? AVATAR_VERSION : null}
              className="size-6"
            />
            <span className="truncate">{actor.name}</span>
          </span>
        );
      },
    },
    {
      accessorKey: "action",
      header: "操作",
      cell: ({ row }) => labelOf(AUDIT_ACTION_LABELS, row.original.action),
    },
    {
      id: "target",
      header: "対象",
      cell: ({ row }) => <span className="font-mono text-xs">{targetText(row.original)}</span>,
    },
    {
      accessorKey: "result",
      header: "結果",
      cell: ({ row }) => <ResultBadge result={row.original.result} />,
    },
    {
      accessorKey: "ipAddress",
      header: "IP アドレス",
      cell: ({ row }) => row.original.ipAddress ?? "—",
    },
  ];

  return (
    <>
      <p className="text-sm text-muted-foreground">行を押すと、詳細を表示します。</p>
      <DataTable
        columns={columns}
        data={logs}
        getRowId={(log) => log.id}
        onRowClick={setSelected}
        focusableRows
        emptyText="条件に合う監査ログはありません"
      />
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(undefined)}>
        <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-lg">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{labelOf(AUDIT_ACTION_LABELS, selected.action)}</DialogTitle>
                <DialogDescription>
                  <LocalDateTime iso={selected.createdAt} />
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-4 text-sm">
                <section className="flex flex-col gap-1">
                  <h2 className="font-medium">User-Agent</h2>
                  <p className="break-all text-muted-foreground">{selected.userAgent ?? "—"}</p>
                </section>
                <section className="flex flex-col gap-1">
                  <h2 className="font-medium">補足</h2>
                  <DetailText detail={selected.detail} />
                </section>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
