"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { FieldHelp } from "@/components/field-help";
import { FormMessage } from "@/components/form-message";
import { UserAvatar } from "@/components/user-avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { AVATAR_ACCEPT, AVATAR_MESSAGES, checkAvatarFile } from "@/lib/avatar-file";
import { deleteAvatar, uploadAvatar } from "./actions";

export function AvatarForm({
  userId,
  name,
  avatarUpdatedAt,
}: {
  userId: string;
  name: string;
  avatarUpdatedAt: string | null;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  // プレビューの URL（blob:）は、使い終わったら解放する
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const choose = (selected: File | undefined) => {
    setError(undefined);
    setFile(undefined);
    setPreview(undefined);
    if (!selected) return;
    const problem = checkAvatarFile(selected);
    if (problem) {
      setError(AVATAR_MESSAGES[problem]);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
  };

  const save = () => {
    if (!file) return;
    setError(undefined);
    startTransition(async () => {
      const formData = new FormData();
      formData.append("file", file);
      const result = await uploadAvatar(formData);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success("アイコンを保存しました。");
      router.refresh();
    });
  };

  const remove = () => {
    setError(undefined);
    startTransition(async () => {
      const result = await deleteAvatar();
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success("アイコンを削除しました。");
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {error && <FormMessage type="error" text={error} />}
      <div className="flex flex-wrap items-center gap-6">
        {preview ? (
          <Avatar className="size-24">
            <AvatarImage src={preview} alt="選んだ画像のプレビュー" />
          </Avatar>
        ) : (
          <UserAvatar
            userId={userId}
            name={name}
            avatarUpdatedAt={avatarUpdatedAt}
            className="size-24 text-3xl"
          />
        )}
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-1">
            <input
              ref={inputRef}
              id="avatar-file"
              type="file"
              accept={AVATAR_ACCEPT}
              className="sr-only"
              onChange={(event) => choose(event.target.files?.[0])}
            />
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => inputRef.current?.click()}
            >
              画像を選ぶ
            </Button>
            <FieldHelp label="アイコン">
              PNG・JPEG・WebP の画像（1MB
              まで）を使えます。画像に含まれる撮影場所などの情報は消さずに保存されます。
            </FieldHelp>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={pending || !file} onClick={save}>
              アイコンを保存
            </Button>
            {avatarUpdatedAt && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="outline" disabled={pending}>
                    アイコンを削除
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>アイコンを削除しますか？</AlertDialogTitle>
                    <AlertDialogDescription>
                      削除すると、ユーザー名の頭文字を表示します。
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>キャンセル</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" onClick={remove}>
                      削除する
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
