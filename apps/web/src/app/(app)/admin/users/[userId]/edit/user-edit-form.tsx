"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { UserStatusBadge } from "@/components/admin/status-badge";
import { FormMessage } from "@/components/form-message";
import { LocalDateTime } from "@/components/local-date-time";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { UserAvatar } from "@/components/user-avatar";
import type { AdminUser } from "@/lib/admin/schemas";
import {
  changedValues,
  savedMessage,
  userEditSchema,
  type UserEditInput,
} from "@/lib/admin/user-form";
import { resendInvitation, updateUser } from "../../actions";
import { RoleField } from "../../role-field";

export function UserEditForm({ user, isSelf }: { user: AdminUser; isSelf: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [pending, startTransition] = useTransition();
  // 招待中のユーザーは「有効」を選んだ状態で表示する
  const initial: UserEditInput = {
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status === "disabled" ? "disabled" : "active",
  };
  const form = useForm<UserEditInput>({
    resolver: zodResolver(userEditSchema),
    defaultValues: initial,
  });
  const { errors, isDirty } = form.formState;

  const save = (values: UserEditInput) => {
    setError(undefined);
    const changes = changedValues(initial, values);
    startTransition(async () => {
      const result = await updateUser(user.id, changes);
      if (!result.ok) {
        for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
          form.setError(field as keyof UserEditInput, { message });
        }
        if (!result.fieldErrors) setError(result.message);
        return;
      }
      const message = savedMessage(
        user,
        changes,
        result.data.user,
        result.data.invitationEmailSent,
      );
      if (message.type === "success") toast.success(message.text);
      else toast.error(message.text);
      // 最新の値で画面を作り直す（page.tsx がフォームを作り直す）
      router.refresh();
    });
  };

  const onSubmit = form.handleSubmit((values) => {
    if (values.status === "disabled" && initial.status !== "disabled") {
      setConfirmDisable(true);
      return;
    }
    save(values);
  });

  const onResend = () => {
    setError(undefined);
    startTransition(async () => {
      const result = await resendInvitation(user.id);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success("招待メールを再送しました。リンクの有効期限は 72 時間です。");
    });
  };

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <div className="flex items-center gap-4">
        <UserAvatar
          userId={user.id}
          name={user.name}
          avatarUpdatedAt={user.avatarUpdatedAt}
          className="size-14"
        />
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{user.name}</span>
            <UserStatusBadge status={user.status} />
          </div>
          <span className="font-mono text-xs text-muted-foreground">ID: {user.id}</span>
        </div>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        <dt className="text-muted-foreground">MFA</dt>
        <dd>{user.isMfaEnabled ? "有効" : "無効"}</dd>
        <dt className="text-muted-foreground">前回のログイン日時</dt>
        <dd>{user.lastLoginAt ? <LocalDateTime iso={user.lastLoginAt} /> : "—"}</dd>
        <dt className="text-muted-foreground">登録日時</dt>
        <dd>
          <LocalDateTime iso={user.createdAt} />
        </dd>
        <dt className="text-muted-foreground">更新日時</dt>
        <dd>
          <LocalDateTime iso={user.updatedAt} />
        </dd>
      </dl>

      {user.status === "invited" && (
        <Button variant="outline" className="w-fit" onClick={onResend} disabled={pending}>
          招待を再送
        </Button>
      )}

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {error && <FormMessage type="error" text={error} />}
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="name">ユーザー名</FieldLabel>
          <Input id="name" maxLength={50} aria-invalid={!!errors.name} {...form.register("name")} />
          <FieldError errors={[errors.name]} />
        </Field>
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="email">メールアドレス</FieldLabel>
          <Input
            id="email"
            type="email"
            maxLength={254}
            autoComplete="off"
            aria-invalid={!!errors.email}
            aria-describedby="email-description"
            {...form.register("email")}
          />
          <FieldDescription id="email-description">
            変更すると、このユーザーはすべての端末でログアウトし、変更前のメールアドレスに通知が届きます。
          </FieldDescription>
          <FieldError errors={[errors.email]} />
        </Field>
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <RoleField
              value={field.value}
              onChange={field.onChange}
              error={errors.role?.message}
              disabled={isSelf}
              {...(isSelf ? { description: "自分のロールは変更できません" } : {})}
            />
          )}
        />
        <Controller
          control={form.control}
          name="status"
          render={({ field }) => (
            <FieldSet>
              <FieldLegend variant="label">状態</FieldLegend>
              {isSelf && <FieldDescription>自分の状態は変更できません</FieldDescription>}
              <RadioGroup
                value={field.value}
                onValueChange={field.onChange}
                disabled={isSelf}
                className="flex gap-6"
              >
                {(
                  [
                    ["active", "有効"],
                    ["disabled", "無効"],
                  ] as const
                ).map(([value, label]) => (
                  <Field key={value} orientation="horizontal" className="w-fit">
                    <RadioGroupItem value={value} id={`status-${value}`} />
                    <FieldLabel htmlFor={`status-${value}`} className="font-normal">
                      {label}
                    </FieldLabel>
                  </Field>
                ))}
              </RadioGroup>
            </FieldSet>
          )}
        />
        <div className="flex gap-3">
          <Button type="submit" disabled={pending || !isDirty}>
            保存
          </Button>
          <Button
            variant="outline"
            type="button"
            onClick={() => (isDirty ? setConfirmLeave(true) : router.push("/admin/users"))}
          >
            一覧に戻る
          </Button>
        </div>
      </form>

      <AlertDialog open={confirmDisable} onOpenChange={setConfirmDisable}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ユーザーを無効にする</AlertDialogTitle>
            <AlertDialogDescription>
              {user.name}{" "}
              を無効にしますか？無効にすると、このユーザーはすぐにログアウトし、ログインできなくなります。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>キャンセル</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setConfirmDisable(false);
                save(form.getValues());
              }}
            >
              無効にする
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>変更を破棄する</AlertDialogTitle>
            <AlertDialogDescription>
              保存していない変更があります。破棄して一覧に戻りますか？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>キャンセル</AlertDialogCancel>
            <AlertDialogAction asChild>
              <Link href="/admin/users">破棄して戻る</Link>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
