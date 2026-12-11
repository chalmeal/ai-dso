"use client";

// 管理者設定のメニュー（アイコンはクライアントの部品に渡すため、このファイルで決める）
import { ActivityIcon, ScrollTextIcon, UsersIcon } from "lucide-react";
import { SectionNav } from "@/components/app/section-nav";

const items = [
  { href: "/admin/users", label: "ユーザー", icon: UsersIcon },
  { href: "/admin/audit-logs", label: "監査ログ", icon: ScrollTextIcon },
  { href: "/admin/event-logs", label: "イベントログ", icon: ActivityIcon },
];

export function AdminNav() {
  return <SectionNav label="管理者設定" items={items} />;
}
