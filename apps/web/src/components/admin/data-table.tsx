"use client";

// 一覧の表（shadcn/ui の Table と TanStack Table）。並び替え・ページングは backend で行う
// （manualSorting・manualPagination）。並び替えの状態は URL のクエリ（sort）で持つ。
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import type { KeyboardEvent } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function DataTable<T>({
  columns,
  data,
  emptyText,
  getRowId,
  onRowClick,
  focusableRows = false,
}: {
  columns: ColumnDef<T>[];
  data: T[];
  emptyText: string;
  getRowId: (row: T) => string;
  /** 行を押したときの操作 */
  onRowClick?: (row: T) => void;
  /** true なら、行を Tab で選べるようにし、Enter・Space でも onRowClick を呼ぶ（行の中にリンクがない表で使う） */
  focusableRows?: boolean;
}) {
  // TanStack Table の useReactTable は、React Compiler の自動メモ化と合わない（公式の既知の制約）
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
  });

  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => (
                <TableHead key={header.id} className="whitespace-nowrap">
                  {header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="h-24 text-center text-muted-foreground"
              >
                {emptyText}
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                className={
                  onRowClick
                    ? "cursor-pointer focus-visible:bg-muted focus-visible:outline-none"
                    : undefined
                }
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                {...(onRowClick && focusableRows
                  ? {
                      tabIndex: 0,
                      onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onRowClick(row.original);
                        }
                      },
                    }
                  : {})}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
