"use client";

// 監査ログの操作者の選択。ユーザー名・メールアドレスで検索して選ぶ（Popover と Input。GET /users で候補を出す）。
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { searchActors } from "./actions";

export interface Actor {
  id: string;
  name: string;
}

/** 入力が止まってから検索するまでの時間（ミリ秒） */
const SEARCH_DELAY_MS = 300;

export function ActorPicker({
  value,
  onChange,
  labelledBy,
}: {
  value: Actor | undefined;
  onChange: (actor: Actor | undefined) => void;
  labelledBy: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<(Actor & { email: string })[]>([]);
  const [message, setMessage] = useState<string>();
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const search = (text: string) => {
    setQuery(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      startTransition(async () => {
        if (!text.trim()) {
          setCandidates([]);
          setMessage(undefined);
          return;
        }
        const result = await searchActors(text);
        if (result.ok) {
          setCandidates(result.data);
          setMessage(result.data.length === 0 ? "該当するユーザーはいません" : undefined);
        } else {
          setCandidates([]);
          setMessage(result.message);
        }
      });
    }, SEARCH_DELAY_MS);
  };

  const select = (actor: Actor | undefined) => {
    onChange(actor);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-labelledby={labelledBy}
          aria-haspopup="dialog"
          className="w-full justify-between font-normal"
        >
          <span className="truncate">{value ? value.name : "すべて"}</span>
          <ChevronsUpDownIcon className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-2" align="start">
        <Input
          type="search"
          placeholder="ユーザー名・メールアドレスで検索"
          aria-label="操作者を検索"
          maxLength={254}
          value={query}
          onChange={(event) => search(event.target.value)}
          autoFocus
        />
        <ul className="mt-2 flex max-h-64 flex-col overflow-y-auto" aria-busy={pending}>
          <li>
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
              onClick={() => select(undefined)}
            >
              <CheckIcon className={cn("size-4", value ? "invisible" : "")} aria-hidden />
              すべて
            </button>
          </li>
          {candidates.map((candidate) => (
            <li key={candidate.id}>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
                onClick={() => select({ id: candidate.id, name: candidate.name })}
              >
                <CheckIcon
                  className={cn("size-4 shrink-0", value?.id === candidate.id ? "" : "invisible")}
                  aria-hidden
                />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{candidate.name}</span>
                  <span className="truncate text-xs text-muted-foreground">{candidate.email}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {message && <p className="px-2 py-1.5 text-sm text-muted-foreground">{message}</p>}
      </PopoverContent>
    </Popover>
  );
}
