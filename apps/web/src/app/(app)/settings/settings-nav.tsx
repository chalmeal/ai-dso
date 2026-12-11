"use client";

// 個人設定のメニュー（アイコンはクライアントの部品に渡すため、このファイルで決める）
import { KeyRoundIcon, MegaphoneIcon, UserIcon } from "lucide-react";
import { SectionNav } from "@/components/app/section-nav";

const items = [
  { href: "/settings/profile", label: "基本情報", icon: UserIcon },
  { href: "/settings/security", label: "セキュリティ", icon: KeyRoundIcon },
  { href: "/settings/releases", label: "リリース情報", icon: MegaphoneIcon },
];

export function SettingsNav() {
  return <SectionNav label="個人設定" items={items} />;
}
