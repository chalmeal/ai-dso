"use client";

// 利用者のアイコン。画像は web の GET /avatars/{userId} から取得し、ない・取得できないときは頭文字を表示する。
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { avatarUrl, initialOf } from "@/lib/avatar-file";
import { cn } from "@/lib/utils";

export function UserAvatar({
  userId,
  name,
  avatarUpdatedAt,
  className,
}: {
  userId: string;
  name: string;
  avatarUpdatedAt: string | null;
  className?: string;
}) {
  const src = avatarUrl(userId, avatarUpdatedAt);
  return (
    <Avatar className={cn(className)}>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback>{initialOf(name)}</AvatarFallback>
    </Avatar>
  );
}
