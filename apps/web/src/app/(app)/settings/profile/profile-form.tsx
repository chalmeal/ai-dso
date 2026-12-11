"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { profileFormSchema, type ProfileInput } from "@/lib/profile-schema";
import { updateName } from "./actions";

export function ProfileForm({ name }: { name: string }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const form = useForm<ProfileInput>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { name },
  });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(undefined);
    startTransition(async () => {
      const result = await updateName(values);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      form.reset({ name: values.name });
      toast.success("ユーザー名を保存しました。");
      // トップバーの表示も新しい名前にする
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {error && <FormMessage type="error" text={error} />}
      <Field data-invalid={!!errors.name}>
        <FieldLabel htmlFor="name">ユーザー名</FieldLabel>
        <Input
          id="name"
          autoComplete="name"
          maxLength={50}
          aria-invalid={!!errors.name}
          {...form.register("name")}
        />
        <FieldError errors={[errors.name]} />
      </Field>
      <Button type="submit" className="w-fit" disabled={pending || !isDirty}>
        保存
      </Button>
    </form>
  );
}
