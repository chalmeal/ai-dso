"use client";

import { REGEXP_ONLY_DIGITS } from "input-otp";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { backToLogin, resendMfaCode, verifyMfaCode } from "./actions";

const RESEND_INTERVAL_SECONDS = 60;
const MAX_RESENDS = 3;

export function MfaForm() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const [waitSeconds, setWaitSeconds] = useState(RESEND_INTERVAL_SECONDS);
  const [remainingResends, setRemainingResends] = useState(MAX_RESENDS);

  // 再送のボタンは、前回の送信から 60 秒たつまで押せないようにする（backend でも確かめる）
  useEffect(() => {
    if (waitSeconds <= 0) return;
    const timer = setTimeout(() => setWaitSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [waitSeconds]);

  const submit = (value: string) => {
    if (!/^[0-9]{6}$/.test(value)) {
      setError("6 桁の数字を入力してください。");
      return;
    }
    setError(undefined);
    startTransition(async () => {
      const result = await verifyMfaCode(value);
      if (!result.ok) {
        setError(result.message);
        setCode("");
      }
    });
  };

  const resend = () => {
    setError(undefined);
    startTransition(async () => {
      const result = await resendMfaCode();
      if (result.ok) {
        setRemainingResends(result.data.remainingResends);
        setWaitSeconds(RESEND_INTERVAL_SECONDS);
        setCode("");
        toast.success("新しい確認コードを送りました。前のコードは使えません。");
      } else {
        setError(result.message);
      }
    });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit(code);
      }}
    >
      {error && <FormMessage type="error" text={error} />}
      <div className="flex flex-col items-center gap-2">
        <label htmlFor="code" className="text-sm font-medium">
          確認コード
        </label>
        <InputOTP
          id="code"
          maxLength={6}
          pattern={REGEXP_ONLY_DIGITS}
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={setCode}
          // 6 桁を入力したら自動で送信する
          onComplete={submit}
          disabled={pending}
          aria-invalid={!!error}
        >
          <InputOTPGroup>
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <InputOTPSlot key={index} index={index} className="size-12 text-xl" />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </div>
      <Button type="submit" disabled={pending}>
        確認
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={resend}
        disabled={pending || waitSeconds > 0 || remainingResends <= 0}
      >
        {remainingResends <= 0
          ? "再送の上限に達しました"
          : waitSeconds > 0
            ? `コードを再送（${waitSeconds} 秒後に押せます）`
            : "コードを再送"}
      </Button>
      <Button type="button" variant="link" onClick={() => startTransition(() => backToLogin())}>
        ログイン画面に戻る
      </Button>
    </form>
  );
}
