// ログイン後の共通レイアウト（トップバー・サイドバー）。設計書: docs/spec/screen/layout.md
import { cookies } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { AppSidebar } from "@/components/app/app-sidebar";
import { UserMenu } from "@/components/app/user-menu";
import { FormMessage } from "@/components/form-message";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getConfig } from "@/config";
import { requireCurrentUser } from "@/lib/me";

/** サイドバーの開閉の状態を保存する Cookie（shadcn/ui の Sidebar が書く。開閉の状態だけを入れる） */
const SIDEBAR_COOKIE = "sidebar_state";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const current = await requireCurrentUser();
  const defaultOpen = (await cookies()).get(SIDEBAR_COOKIE)?.value !== "false";
  const appName = getConfig().APP_NAME;

  return (
    // サイドバーを閉じたときの項目名は Tooltip で表示する（TooltipProvider が必要）
    <TooltipProvider>
      <div style={{ "--header-height": "3.5rem" } as CSSProperties}>
        <SidebarProvider defaultOpen={defaultOpen} className="flex flex-col">
          <header className="sticky top-0 z-50 flex h-(--header-height) shrink-0 items-center gap-2 border-b bg-background px-3">
            <SidebarTrigger aria-label="サイドバーを開閉" />
            <Link href="/dashboard" className="flex min-w-0 items-center gap-2 font-semibold">
              <Image src="/app-icon.svg" alt="" width={28} height={28} unoptimized priority />
              <span className="truncate">{appName}</span>
            </Link>
            <div className="ml-auto">
              {current.status === "ok" && (
                <UserMenu
                  userId={current.me.id}
                  name={current.me.name}
                  email={current.me.email}
                  avatarUpdatedAt={current.me.avatarUpdatedAt}
                />
              )}
            </div>
          </header>
          <div className="flex flex-1">
            <AppSidebar isAdmin={current.status === "ok" && current.me.role === "admin"} />
            <SidebarInset>
              <main className="mx-auto flex w-full flex-col gap-6 p-4 md:w-4/5 md:p-6">
                {current.status === "ok" ? (
                  children
                ) : (
                  <FormMessage
                    type="error"
                    text="情報を取得できませんでした。画面を再読み込みしてください。"
                  />
                )}
              </main>
            </SidebarInset>
          </div>
        </SidebarProvider>
      </div>
    </TooltipProvider>
  );
}
