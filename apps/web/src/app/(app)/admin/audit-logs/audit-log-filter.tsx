"use client";

// 監査ログの検索の条件。条件は URL のクエリに入れる（検索するとページは 1 に戻す）。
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
import { AUDIT_ACTION_LABELS, RESULT_LABELS } from "@/lib/admin/labels";
import { checkPeriod, isoToLocalInput, PERIOD_MESSAGE } from "@/lib/admin/period";
import { BrowserOnly, PeriodFields, PeriodHelp } from "../period-fields";
import { ActorPicker, type Actor } from "./actor-picker";

const ALL = "all";

interface Props {
  from: string | undefined;
  to: string | undefined;
  actor: Actor | undefined;
  action: string;
  result: string;
}

export function AuditLogFilter(props: Props) {
  return (
    <BrowserOnly>
      {/* URL の条件が変わったら、入力の値を作り直す */}
      <AuditLogFilterForm key={JSON.stringify(props)} {...props} />
    </BrowserOnly>
  );
}

function AuditLogFilterForm(props: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [from, setFrom] = useState(() => isoToLocalInput(props.from));
  const [to, setTo] = useState(() => isoToLocalInput(props.to));
  const [actor, setActor] = useState(props.actor);
  const [action, setAction] = useState(props.action || ALL);
  const [result, setResult] = useState(props.result || ALL);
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
    if (actor) next.set("actorUserId", actor.id);
    if (action !== ALL) next.set("action", action);
    if (result !== ALL) next.set("result", result);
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
        <Field className="md:w-52">
          <FieldLabel id="actor-label">操作者</FieldLabel>
          <ActorPicker value={actor} onChange={setActor} labelledBy="actor-label" />
        </Field>
        <Field className="md:w-52">
          <FieldLabel htmlFor="action">操作の種類</FieldLabel>
          <Select value={action} onValueChange={setAction}>
            <SelectTrigger id="action" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>すべて</SelectItem>
              {Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field className="md:w-32">
          <FieldLabel htmlFor="result">結果</FieldLabel>
          <Select value={result} onValueChange={setResult}>
            <SelectTrigger id="result" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>すべて</SelectItem>
              {Object.entries(RESULT_LABELS).map(([value, label]) => (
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
