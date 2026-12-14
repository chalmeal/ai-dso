"use client";

// 日時の入力（shadcn/ui の Popover・Calendar と、時刻の Input）。
// 値は datetime-local と同じ形（YYYY-MM-DDTHH:mm、利用者のタイムゾーン）で、空文字は未指定を表す。
import { CalendarIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { ja } from "react-day-picker/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");

/** YYYY-MM-DD を、その日のローカルの日付にする */
function parseDate(text: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return undefined;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

const dateText = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function DateTimePicker({
  id,
  value,
  onChange,
  invalid,
  describedBy,
  defaultTime,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  describedBy?: string;
  /** 日付だけを選んだときの時刻（HH:mm） */
  defaultTime: string;
}) {
  const [open, setOpen] = useState(false);
  const [datePart = "", timePart = ""] = value ? value.split("T") : [];
  const selected = parseDate(datePart);

  return (
    <div className="flex gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className={cn("flex-1 justify-start font-normal", !value && "text-muted-foreground")}
          >
            <CalendarIcon />
            {value ? `${datePart.replaceAll("-", "/")} ${timePart}` : "日時を選ぶ"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            locale={ja}
            selected={selected}
            defaultMonth={selected}
            onSelect={(date) => {
              if (date) onChange(`${dateText(date)}T${timePart || defaultTime}`);
            }}
          />
          <div className="flex items-center gap-2 border-t p-3">
            <label htmlFor={`${id}-time`} className="text-sm text-muted-foreground">
              時刻
            </label>
            <Input
              id={`${id}-time`}
              type="time"
              step={60}
              value={timePart}
              disabled={!datePart}
              onChange={(event) => {
                if (datePart && event.target.value) {
                  onChange(`${datePart}T${event.target.value}`);
                }
              }}
              className="w-28 appearance-none bg-background [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"
            />
            <Button type="button" size="sm" className="ml-auto" onClick={() => setOpen(false)}>
              決定
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="日時を消す"
          onClick={() => onChange("")}
        >
          <XIcon />
        </Button>
      )}
    </div>
  );
}
