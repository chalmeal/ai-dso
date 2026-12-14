"use client";

// 期間（開始・終了）の入力（Calendar の Picker）。利用者のタイムゾーンで入力し、検索のときに UTC にして URL に入れる。
import { useSyncExternalStore, type ReactNode } from "react";
import { DateTimePicker } from "@/components/admin/date-time-picker";
import { Field, FieldLabel } from "@/components/ui/field";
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
      <Field className="md:w-60" data-invalid={invalid}>
        <FieldLabel htmlFor="from">期間（開始）</FieldLabel>
        <DateTimePicker
          id="from"
          value={from}
          onChange={onFromChange}
          invalid={invalid}
          describedBy="period-help"
          defaultTime="00:00"
        />
      </Field>
      <Field className="md:w-60" data-invalid={invalid}>
        <FieldLabel htmlFor="to">期間（終了）</FieldLabel>
        <DateTimePicker
          id="to"
          value={to}
          onChange={onToChange}
          invalid={invalid}
          describedBy="period-help"
          defaultTime="23:59"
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
