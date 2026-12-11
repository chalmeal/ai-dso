"use client";

// イベントログの一覧の表と詳細（Dialog）。開始日時の新しい順で固定（並び替えはしない）。
import type { ColumnDef } from "@tanstack/react-table";
import { TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { DataTable } from "@/components/admin/data-table";
import { DetailText } from "@/components/admin/detail-text";
import { EventStatusBadge } from "@/components/admin/status-badge";
import { LocalDateTime } from "@/components/local-date-time";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { eventDuration } from "@/lib/admin/duration";
import { EVENT_TYPE_LABELS, labelOf } from "@/lib/admin/labels";
import type { EventLog } from "@/lib/admin/schemas";

/** now: 実行中のイベントの経過時間の基準（画面を取得した日時） */
export function EventLogTable({ logs, now }: { logs: EventLog[]; now: string }) {
  const [selected, setSelected] = useState<EventLog>();
  const columns: ColumnDef<EventLog>[] = [
    {
      accessorKey: "startedAt",
      header: "開始日時",
      cell: ({ row }) => <LocalDateTime iso={row.original.startedAt} />,
    },
    {
      accessorKey: "eventType",
      header: "種類",
      cell: ({ row }) => labelOf(EVENT_TYPE_LABELS, row.original.eventType),
    },
    { accessorKey: "name", header: "名前" },
    {
      accessorKey: "status",
      header: "状態",
      cell: ({ row }) => <EventStatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "message",
      header: "結果の概要",
      cell: ({ row }) => <span className="line-clamp-2">{row.original.message ?? "—"}</span>,
    },
    {
      id: "duration",
      header: "処理時間",
      cell: ({ row }) => {
        const duration = eventDuration(row.original, new Date(now));
        if (!duration.longRunning) {
          return duration.running ? `${duration.text}（経過）` : duration.text;
        }
        return (
          <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
            <TriangleAlertIcon className="size-4" aria-hidden />
            {duration.text}（経過。1 時間を超えています）
          </span>
        );
      },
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
        emptyText="条件に合うイベントログはありません"
      />
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(undefined)}>
        <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-lg">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.name}</DialogTitle>
                <DialogDescription>
                  <LocalDateTime iso={selected.startedAt} />
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-4 text-sm">
                <section className="flex flex-col gap-1">
                  <h2 className="font-medium">終了日時</h2>
                  <p className="text-muted-foreground">
                    {selected.finishedAt ? <LocalDateTime iso={selected.finishedAt} /> : "実行中"}
                  </p>
                </section>
                <section className="flex flex-col gap-1">
                  <h2 className="font-medium">結果の概要</h2>
                  <p className="break-all text-muted-foreground">{selected.message ?? "—"}</p>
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
