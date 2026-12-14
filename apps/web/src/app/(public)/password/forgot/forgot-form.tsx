"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { requestPasswordReset } from "./actions";
import { forgotSchema, type ForgotInput } from "./schema";

export function ForgotForm() {
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm<ForgotInput>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  });
  const { errors } = form.formState;

  if (done) {
    // 登録の有無にかかわらず同じメッセージを出す
    return (
      <FormMessage
        type="success"
        text="入力したメールアドレスが登録されていれば、パスワード再設定のリンクを送りました。リンクの有効期限は 30 分です。メールが届かない場合は、入力したメールアドレスを確かめて、もう一度申請してください。"
      />
    );
  }

  const onSubmit = form.handleSubmit((values) => {
    setError(undefined);
    startTransition(async () => {
      const result = await requestPasswordReset(values);
      if (result.ok) setDone(true);
      else setError(result.message);
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {error && <FormMessage type="error" text={error} />}
      <Field data-invalid={!!errors.email}>
        <FieldLabel htmlFor="email">メールアドレス</FieldLabel>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          aria-invalid={!!errors.email}
          {...form.register("email")}
        />
        <FieldError errors={[errors.email]} />
      </Field>
      <Button type="submit" disabled={pending}>
        送信
      </Button>
    </form>
  );
}
