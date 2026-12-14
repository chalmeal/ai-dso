"use client";

// ログイン後の共通レイアウトのサイドバー。設計書: docs/spec/screen/layout.md
// 項目は「ダッシュボード」「個人設定」「管理者設定」だけにし、それぞれの中の画面は画面の中のメニュー
// （section-nav.tsx）で切り替える。「個人設定」「管理者設定」は、最下部の「設定」のグループに置く。「管理者設定」は admin のときだけ表示する
// （表示の制御で、権限の確認は backend の API が行う）。
import { LayoutDashboardIcon, ShieldIcon, UserCogIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

interface NavItem {
  href: string;
  /** 強調する範囲（このパスと配下） */
  section: string;
  label: string;
  icon: LucideIcon;
}

const mainItems: NavItem[] = [
  { href: "/dashboard", section: "/dashboard", label: "ダッシュボード", icon: LayoutDashboardIcon },
];

const settingItems: NavItem[] = [
  { href: "/settings/profile", section: "/settings", label: "個人設定", icon: UserCogIcon },
];

const adminItem: NavItem = {
  href: "/admin/users",
  section: "/admin",
  label: "管理者設定",
  icon: ShieldIcon,
};

function NavMenu({ items, pathname }: { items: NavItem[]; pathname: string }) {
  return (
    <SidebarMenu>
      {items.map((item) => {
        const active = pathname === item.section || pathname.startsWith(`${item.section}/`);
        return (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
              <Link href={item.href} aria-current={active ? "page" : undefined}>
                <item.icon />
                <span>{item.label}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

export function AppSidebar({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const settings = isAdmin ? [...settingItems, adminItem] : settingItems;
  return (
    <Sidebar
      collapsible="icon"
      // トップバーの下に置く（トップバーの高さは layout.tsx の --header-height）
      className="top-(--header-height) h-[calc(100svh-var(--header-height))]!"
    >
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <NavMenu items={mainItems} pathname={pathname} />
          </SidebarGroupContent>
        </SidebarGroup>
        {/* 設定は最下部に置く（閉じたときは「設定」のラベルが隠れる） */}
        <SidebarGroup className="mt-auto">
          <SidebarGroupLabel>設定</SidebarGroupLabel>
          <SidebarGroupContent>
            <NavMenu items={settings} pathname={pathname} />
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
