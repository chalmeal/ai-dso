"use client";

// トップバーの利用者のアイコンと、押すと開くメニュー。設計書: docs/spec/screen/layout.md
import { LogOutIcon, SettingsIcon } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logout } from "@/app/(app)/actions";

export function UserMenu({
  userId,
  name,
  email,
  avatarUpdatedAt,
}: {
  userId: string;
  name: string;
  email: string;
  avatarUpdatedAt: string | null;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          aria-label="アカウントのメニュー"
        >
          <UserAvatar userId={userId} name={name} avatarUpdatedAt={avatarUpdatedAt} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate font-medium text-foreground">{name}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">{email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings/profile">
            <SettingsIcon />
            個人設定
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={pending} onSelect={() => startTransition(() => logout())}>
          <LogOutIcon />
          ログアウト
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
