"use client";

// 多要素認証の有効・無効のトグル。設計書: docs/spec/screen/settings-security.md
// - すべての利用者に必須の設定では、有効の状態で非活性にする（理由はトグルの下に黄色の Alert で表示する）
// - オンにすると確認コードを送り、コードで有効にできたときに有効になる（それまでは確認中）
// - オフにすると現在のパスワードを入力するダイアログを開き、無効にできたときだけオフになる
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { InfoIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/form-message";
import { PasswordInput } from "@/components/password-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { disableMfa, enableMfa, sendMfaCode } from "./actions";

const RESEND_INTERVAL_SECONDS = 60;
const CODE_SENT = "登録しているメールアドレスに確認コードを送りました。有効期限は 10 分です。";

export function MfaSection({ enabled, required }: { enabled: boolean; required: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  // 有効にする途中（確認コードを送り、入力を待っている）
  const [verifying, setVerifying] = useState(false);
  const [code, setCode] = useState("");
  const [waitSeconds, setWaitSeconds] = useState(0);
  const [remainingResends, setRemainingResends] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  // 再送のボタンは、前回の送信から 60 秒たつまで押せないようにする（backend でも確かめる）
  useEffect(() => {
    if (waitSeconds <= 0) return;
    const timer = setTimeout(() => setWaitSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [waitSeconds]);

  const send = () => {
    setError(undefined);
    startTransition(async () => {
      const result = await sendMfaCode();
      if (!result.ok) {
        setError(result.message);
        // 再送の上限に達したら、トグルをオンにするところからやり直す
        if (result.code === "MFA_RESEND_LIMIT_EXCEEDED") setVerifying(false);
        return;
      }
      setVerifying(true);
      setCode("");
      setRemainingResends(result.data.remainingResends);
      setWaitSeconds(RESEND_INTERVAL_SECONDS);
      toast.success(CODE_SENT);
    });
  };

  const onToggle = (checked: boolean) => {
    setError(undefined);
    if (checked && !enabled) send();
    else if (!checked && verifying) setVerifying(false);
    else if (!checked && enabled) setDialogOpen(true);
  };

  const submitCode = (value: string) => {
    if (!/^[0-9]{6}$/.test(value)) {
      setError("6 桁の数字を入力してください。");
      return;
    }
    setError(undefined);
    startTransition(async () => {
      const result = await enableMfa(value);
      if (!result.ok) {
        setError(result.message);
        setCode("");
        return;
      }
      toast.success(
        "多要素認証を有効にしました。次回のログインから、メールの確認コードの入力が必要になります。",
      );
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Switch
          id="mfa-switch"
          checked={required || enabled || verifying}
          disabled={required || pending}
          onCheckedChange={onToggle}
        />
        <Label htmlFor="mfa-switch">多要素認証</Label>
        {verifying && !enabled && <span className="text-sm text-muted-foreground">確認中</span>}
      </div>
      {required && (
        // エラーではなく、切り替えられない理由の案内のため、黄色で表示する
        <Alert role="status" className="border-amber-300 bg-amber-50 text-amber-900">
          <InfoIcon />
          <AlertDescription className="text-amber-900">
            すべての利用者に必須のため、変更できません。
          </AlertDescription>
        </Alert>
      )}
      {error && !dialogOpen && <FormMessage type="error" text={error} />}
      {verifying && !enabled && (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submitCode(code);
          }}
        >
          <Field className="w-fit">
            <FieldLabel htmlFor="mfa-code">確認コード</FieldLabel>
            <InputOTP
              id="mfa-code"
              maxLength={6}
              pattern={REGEXP_ONLY_DIGITS}
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={setCode}
              disabled={pending}
              aria-invalid={!!error}
            >
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((index) => (
                  <InputOTPSlot key={index} index={index} className="size-12 text-xl" />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              確認コードを送信
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={send}
              disabled={pending || waitSeconds > 0 || remainingResends <= 0}
            >
              {remainingResends <= 0
                ? "再送の上限に達しました"
                : waitSeconds > 0
                  ? `コードを再送（${waitSeconds} 秒後に押せます）`
                  : "コードを再送"}
            </Button>
          </div>
        </form>
      )}
      {enabled && !required && (
        <DisableMfaDialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            setError(undefined);
          }}
          onDisabled={() => {
            setDialogOpen(false);
            toast.success("多要素認証を無効にしました。");
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function DisableMfaDialog({
  open,
  onOpenChange,
  onDisabled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDisabled: () => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const submit = () => {
    if (!password) {
      setError("現在のパスワードを入力してください。");
      return;
    }
    setError(undefined);
    startTransition(async () => {
      const result = await disableMfa(password);
      setPassword("");
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onDisabled();
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setPassword("");
        setError(undefined);
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>多要素認証を無効にする</DialogTitle>
            <DialogDescription>
              多要素認証を無効にすると、パスワードだけでログインできるようになります。無効にするには、現在のパスワードを入力してください。
            </DialogDescription>
          </DialogHeader>
          {error && <FormMessage type="error" text={error} />}
          <Field>
            <FieldLabel htmlFor="mfa-current-password">現在のパスワード</FieldLabel>
            <PasswordInput
              id="mfa-current-password"
              autoComplete="current-password"
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                キャンセル
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={pending}>
              無効にする
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
