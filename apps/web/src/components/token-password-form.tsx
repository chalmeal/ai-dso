"use client";

// メールのリンク（#token=...）から開き、パスワードを設定するフォーム（再設定・初回設定で共通）。
// トークンはフラグメントから読み、アドレスバーから消す。画面のメモリにだけ持ち、ストレージに保存しない（ADR-021）。
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { FormMessage } from "@/components/form-message";
import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldHelp } from "@/components/field-help";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import type { ActionResult } from "@/lib/action-result";
import { readTokenFromHash } from "@/lib/fragment-token";
import { PASSWORD_GUIDE } from "@/lib/messages";
import { newPasswordFormSchema, type NewPasswordInput } from "@/lib/password-schema";

interface Props {
  action: (input: { token: string; password: string; email?: string }) => Promise<ActionResult>;
  passwordLabel: string;
  /** メールアドレスの欄を出す（初回パスワード設定）。招待されたユーザーのものかを backend が照合する */
  withEmail?: boolean;
  missingTokenMessage: string;
  /** トークンがない・無効のときに出すリンクなど */
  recovery?: ReactNode;
}

export function TokenPasswordForm({
  action,
  passwordLabel,
  withEmail = false,
  missingTokenMessage,
  recovery,
}: Props) {
  // undefined: まだ読んでいない、null: トークンがない
  const [token, setToken] = useState<string | null>();
  const [error, setError] = useState<string>();
  const [tokenInvalid, setTokenInvalid] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm<NewPasswordInput>({
    resolver: zodResolver(newPasswordFormSchema(withEmail)),
    defaultValues: { email: "", password: "", confirmation: "" },
  });
  const { errors } = form.formState;

  // 読んだトークン（undefined: まだ読んでいない）。開発モードの Strict Mode では useEffect が 2 回続けて動き、
  // 2 回目にはフラグメントがもう消えているため、URL を読むのは 1 回目だけにして、その値を使い回す
  const tokenRef = useRef<string | null>(undefined);

  useEffect(() => {
    if (tokenRef.current === undefined) {
      tokenRef.current = readTokenFromHash(window.location.hash) ?? null;
      if (window.location.hash) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    }
    // フラグメントは描画のあとでしか読めないため、ここで状態を決める
    setToken(tokenRef.current);
  }, []);

  if (token === undefined) return null;
  if (token === null) {
    return (
      <div className="flex flex-col gap-4">
        <FormMessage type="error" text={missingTokenMessage} />
        {recovery}
      </div>
    );
  }

  const onSubmit = form.handleSubmit((values) => {
    setError(undefined);
    startTransition(async () => {
      const result = await action({
        token,
        password: values.password,
        ...(withEmail ? { email: values.email } : {}),
      });
      if (!result.ok) {
        setError(result.message);
        if (result.fieldErrors?.email) {
          form.setError("email", { message: result.fieldErrors.email });
        }
        if (result.fieldErrors?.password) {
          form.setError("password", { message: result.fieldErrors.password });
        }
        setTokenInvalid(result.code === "TOKEN_INVALID");
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {error && <FormMessage type="error" text={error} />}
      {tokenInvalid && recovery}
      <FieldGroup>
        {withEmail && (
          <Field data-invalid={!!errors.email}>
            <div className="flex items-center gap-1">
              <FieldLabel htmlFor="email">メールアドレス</FieldLabel>
              <FieldHelp label="メールアドレス">
                招待メールを受け取ったメールアドレスを入力してください。
              </FieldHelp>
            </div>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              aria-invalid={!!errors.email}
              {...form.register("email")}
            />
            <FieldError errors={[errors.email]} />
          </Field>
        )}
        <Field data-invalid={!!errors.password}>
          <div className="flex items-center gap-1">
            <FieldLabel htmlFor="password">{passwordLabel}</FieldLabel>
            <FieldHelp label={passwordLabel}>{PASSWORD_GUIDE}</FieldHelp>
          </div>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            {...form.register("password")}
          />
          <FieldError errors={[errors.password]} />
        </Field>
        <Field data-invalid={!!errors.confirmation}>
          <FieldLabel htmlFor="confirmation">{passwordLabel}（確認）</FieldLabel>
          <PasswordInput
            id="confirmation"
            autoComplete="new-password"
            aria-invalid={!!errors.confirmation}
            {...form.register("confirmation")}
          />
          <FieldError errors={[errors.confirmation]} />
        </Field>
      </FieldGroup>
      <Button type="submit" disabled={pending}>
        設定
      </Button>
    </form>
  );
}
