"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { userCreateSchema, type UserCreateInput } from "@/lib/admin/user-form";
import { createUser } from "../actions";
import { RoleField } from "../role-field";

export function UserCreateForm() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const form = useForm<UserCreateInput>({
    resolver: zodResolver(userCreateSchema),
    defaultValues: { name: "", email: "", role: "normal" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(undefined);
    startTransition(async () => {
      const result = await createUser(values);
      if (!result.ok) {
        for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
          form.setError(field as keyof UserCreateInput, { message });
        }
        if (!result.fieldErrors) setError(result.message);
        return;
      }
      if (result.data.invitationEmailSent) {
        toast.success("ユーザーを登録し、招待メールを送りました。");
        router.push("/admin/users");
      } else {
        // 登録は済んでいるため、招待を再送できる編集の画面に移る
        toast.error(
          "ユーザーを登録しましたが、招待メールを送れませんでした。時間をおいて「招待を再送」を押してください。",
        );
        router.push(`/admin/users/${result.data.userId}/edit`);
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-xl flex-col gap-5">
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
          {...form.register("email")}
        />
        <FieldError errors={[errors.email]} />
      </Field>
      <Controller
        control={form.control}
        name="role"
        render={({ field }) => (
          <RoleField value={field.value} onChange={field.onChange} error={errors.role?.message} />
        )}
      />
      <p className="text-sm text-muted-foreground">
        登録すると、入力したメールアドレスに招待メールを送ります。招待のリンクの有効期限は 72
        時間です。
      </p>
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          登録
        </Button>
        <Button variant="outline" asChild>
          <Link href="/admin/users">キャンセル</Link>
        </Button>
      </div>
    </form>
  );
}
