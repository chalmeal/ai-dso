"use client";

// 期間（開始・終了）の入力。利用者のタイムゾーンで入力し、検索のときに UTC にして URL に入れる。
import { useSyncExternalStore, type ReactNode } from "react";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

const subscribe = () => () => {};

/**
 * ブラウザでだけ描画する（期間の入力の値は利用者のタイムゾーンで決まり、サーバーでは分からないため）。
 * サーバーの描画では、同じ高さの Skeleton を表示する。
 */
export function BrowserOnly({ children }: { children: ReactNode }) {
  const isBrowser = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return isBrowser ? children : <Skeleton className="h-24 w-full" />;
}

export function PeriodFields({
  from,
  to,
  onFromChange,
  onToChange,
  invalid,
}: {
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  invalid: boolean;
}) {
  return (
    <>
      <Field className="md:w-52" data-invalid={invalid}>
        <FieldLabel htmlFor="from">期間（開始）</FieldLabel>
        <Input
          id="from"
          type="datetime-local"
          value={from}
          aria-invalid={invalid}
          aria-describedby="period-help"
          onChange={(event) => onFromChange(event.target.value)}
        />
      </Field>
      <Field className="md:w-52" data-invalid={invalid}>
        <FieldLabel htmlFor="to">期間（終了）</FieldLabel>
        <Input
          id="to"
          type="datetime-local"
          value={to}
          aria-invalid={invalid}
          aria-describedby="period-help"
          onChange={(event) => onToChange(event.target.value)}
        />
      </Field>
    </>
  );
}

export function PeriodHelp() {
  return (
    <p id="period-help" className="text-sm text-muted-foreground">
      期間を入力しないときは、直近 7 日間を表示します。期間は 366 日以内で指定してください。
    </p>
  );
}
