"use client";

// イベントログの検索の条件。条件は URL のクエリに入れる（検索するとページは 1 に戻す）。
import { SearchIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EVENT_STATUS_LABELS, EVENT_TYPE_LABELS } from "@/lib/admin/labels";
import { checkPeriod, isoToLocalInput, PERIOD_MESSAGE } from "@/lib/admin/period";
import { BrowserOnly, PeriodFields, PeriodHelp } from "../period-fields";

const ALL = "all";

interface Props {
  from: string | undefined;
  to: string | undefined;
  eventType: string;
  status: string;
}

export function EventLogFilter(props: Props) {
  return (
    <BrowserOnly>
      {/* URL の条件が変わったら、入力の値を作り直す */}
      <EventLogFilterForm key={JSON.stringify(props)} {...props} />
    </BrowserOnly>
  );
}

function EventLogFilterForm(props: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [from, setFrom] = useState(() => isoToLocalInput(props.from));
  const [to, setTo] = useState(() => isoToLocalInput(props.to));
  const [eventType, setEventType] = useState(props.eventType || ALL);
  const [status, setStatus] = useState(props.status || ALL);
  const [invalid, setInvalid] = useState(false);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const period = checkPeriod(from, to, new Date());
    if (!period.ok) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const next = new URLSearchParams();
    if (period.from) next.set("from", period.from);
    if (period.to) next.set("to", period.to);
    if (eventType !== ALL) next.set("eventType", eventType);
    if (status !== ALL) next.set("status", status);
    const perPage = searchParams.get("perPage");
    if (perPage) next.set("perPage", perPage);
    const text = next.toString();
    router.push(text ? `${pathname}?${text}` : pathname);
  };

  return (
    <form role="search" onSubmit={onSubmit} className="flex flex-col gap-3">
      {invalid && <FormMessage type="error" text={PERIOD_MESSAGE} />}
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <PeriodFields
          from={from}
          to={to}
          onFromChange={setFrom}
          onToChange={setTo}
          invalid={invalid}
        />
        <Field className="md:w-36">
          <FieldLabel htmlFor="eventType">種類</FieldLabel>
          <Select value={eventType} onValueChange={setEventType}>
            <SelectTrigger id="eventType" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>すべて</SelectItem>
              {Object.entries(EVENT_TYPE_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field className="md:w-36">
          <FieldLabel htmlFor="status">状態</FieldLabel>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger id="status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>すべて</SelectItem>
              {Object.entries(EVENT_STATUS_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Button type="submit" className="md:w-fit">
          <SearchIcon />
          検索
        </Button>
      </div>
      <PeriodHelp />
    </form>
  );
}
