"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FieldHelp } from "@/components/field-help";
import { FormMessage } from "@/components/form-message";
import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { PASSWORD_GUIDE } from "@/lib/messages";
import { newPasswordFormSchema } from "@/lib/password-schema";
import { changePassword } from "./actions";

const schema = z
  .object({ currentPassword: z.string().min(1, "現在のパスワードを入力してください。").max(128) })
  .and(newPasswordFormSchema(false));
type Input = z.infer<typeof schema>;

export function PasswordForm() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const form = useForm<Input>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", email: "", password: "", confirmation: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(undefined);
    startTransition(async () => {
      const result = await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.password,
      });
      if (!result.ok) {
        setError(result.message);
        form.resetField("currentPassword");
        return;
      }
      form.reset();
      toast.success("パスワードを変更しました。ほかの端末ではログアウトしました。");
      // 最終変更日時を新しくする
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-md flex-col gap-4">
      {error && <FormMessage type="error" text={error} />}
      <FieldGroup>
        <Field data-invalid={!!errors.currentPassword}>
          <FieldLabel htmlFor="current-password">現在のパスワード</FieldLabel>
          <PasswordInput
            id="current-password"
            autoComplete="current-password"
            aria-invalid={!!errors.currentPassword}
            {...form.register("currentPassword")}
          />
          <FieldError errors={[errors.currentPassword]} />
        </Field>
        <Field data-invalid={!!errors.password}>
          <div className="flex items-center gap-1">
            <FieldLabel htmlFor="new-password">新しいパスワード</FieldLabel>
            <FieldHelp label="新しいパスワード">
              {PASSWORD_GUIDE}変更すると、ほかの端末ではログアウトします。
            </FieldHelp>
          </div>
          <PasswordInput
            id="new-password"
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            {...form.register("password")}
          />
          <FieldError errors={[errors.password]} />
        </Field>
        <Field data-invalid={!!errors.confirmation}>
          <FieldLabel htmlFor="confirmation">新しいパスワード（確認）</FieldLabel>
          <PasswordInput
            id="confirmation"
            autoComplete="new-password"
            aria-invalid={!!errors.confirmation}
            {...form.register("confirmation")}
          />
          <FieldError errors={[errors.confirmation]} />
        </Field>
      </FieldGroup>
      <Button type="submit" className="w-fit" disabled={pending}>
        変更
      </Button>
    </form>
  );
}
