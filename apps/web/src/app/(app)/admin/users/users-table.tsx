"use client";

// ユーザーの一覧の表。ユーザー名・前回のログイン日時・登録日時の列見出しで並び替える（URL の sort）。
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DataTable } from "@/components/admin/data-table";
import { UserStatusBadge } from "@/components/admin/status-badge";
import { LocalDateTime } from "@/components/local-date-time";
import { UserAvatar } from "@/components/user-avatar";
import { labelOf, ROLE_LABELS } from "@/lib/admin/labels";
import { nextSort, type SortKey } from "@/lib/admin/list-query";
import type { AdminUser } from "@/lib/admin/schemas";

function SortHeader({ label, sortKey, sort }: { label: string; sortKey: SortKey; sort: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const next = new URLSearchParams(searchParams.toString());
  next.set("sort", nextSort(sort, sortKey));
  next.set("page", "1");
  const Icon =
    sort === sortKey ? ArrowUpIcon : sort === `-${sortKey}` ? ArrowDownIcon : ArrowUpDownIcon;
  const state = sort === sortKey ? "（昇順）" : sort === `-${sortKey}` ? "（降順）" : "";
  return (
    <Link
      href={`${pathname}?${next.toString()}`}
      className="inline-flex items-center gap-1 hover:text-foreground"
      onClick={(event) => event.stopPropagation()}
    >
      {label}
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">{state || "（並び替え）"}</span>
    </Link>
  );
}

const dateCell = (value: string | null) => (value ? <LocalDateTime iso={value} /> : "—");

export function UsersTable({ users, sort }: { users: AdminUser[]; sort: string }) {
  const router = useRouter();
  const columns: ColumnDef<AdminUser>[] = [
    {
      id: "avatar",
      header: () => <span className="sr-only">アイコン</span>,
      cell: ({ row }) => (
        <UserAvatar
          userId={row.original.id}
          name={row.original.name}
          avatarUpdatedAt={row.original.avatarUpdatedAt}
          className="size-8"
        />
      ),
    },
    {
      accessorKey: "name",
      header: () => <SortHeader label="ユーザー名" sortKey="name" sort={sort} />,
      cell: ({ row }) => (
        <Link
          href={`/admin/users/${row.original.id}/edit`}
          className="font-medium hover:underline"
          onClick={(event) => event.stopPropagation()}
        >
          {row.original.name}
        </Link>
      ),
    },
    { accessorKey: "email", header: "メールアドレス" },
    {
      accessorKey: "role",
      header: "ロール",
      cell: ({ row }) => labelOf(ROLE_LABELS, row.original.role),
    },
    {
      accessorKey: "status",
      header: "状態",
      cell: ({ row }) => <UserStatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "isMfaEnabled",
      header: "MFA",
      cell: ({ row }) => (row.original.isMfaEnabled ? "有効" : "無効"),
    },
    {
      accessorKey: "lastLoginAt",
      header: () => <SortHeader label="前回のログイン日時" sortKey="lastLoginAt" sort={sort} />,
      cell: ({ row }) => dateCell(row.original.lastLoginAt),
    },
    {
      accessorKey: "createdAt",
      header: () => <SortHeader label="登録日時" sortKey="createdAt" sort={sort} />,
      cell: ({ row }) => dateCell(row.original.createdAt),
    },
  ];
  return (
    <DataTable
      columns={columns}
      data={users}
      getRowId={(user) => user.id}
      emptyText="条件に合うユーザーはいません"
      onRowClick={(user) => router.push(`/admin/users/${user.id}/edit`)}
    />
  );
}
