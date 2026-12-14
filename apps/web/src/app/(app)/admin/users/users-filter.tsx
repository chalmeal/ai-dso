"use client";

// ユーザーの一覧の検索の条件。条件は URL のクエリに入れる（検索するとページは 1 に戻す）。
import { SearchIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ROLE_LABELS, USER_STATUS_LABELS } from "@/lib/admin/labels";

const ALL = "all";

export function UsersFilter(props: { q: string; role: string; status: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(props.q);
  const [role, setRole] = useState(props.role || ALL);
  const [status, setStatus] = useState(props.status || ALL);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next = new URLSearchParams();
    const sort = searchParams.get("sort");
    const perPage = searchParams.get("perPage");
    if (q.trim()) next.set("q", q.trim());
    if (role !== ALL) next.set("role", role);
    if (status !== ALL) next.set("status", status);
    if (sort) next.set("sort", sort);
    if (perPage) next.set("perPage", perPage);
    const text = next.toString();
    router.push(text ? `${pathname}?${text}` : pathname);
  };

  return (
    <form
      role="search"
      onSubmit={onSubmit}
      className="flex flex-col gap-3 md:flex-row md:items-end"
    >
      <Field className="md:flex-1">
        <FieldLabel htmlFor="q">検索</FieldLabel>
        <Input
          id="q"
          type="search"
          placeholder="ユーザー名・メールアドレス"
          maxLength={254}
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
      </Field>
      <Field className="md:w-36">
        <FieldLabel htmlFor="role">ロール</FieldLabel>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger id="role" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>すべて</SelectItem>
            {Object.entries(ROLE_LABELS).map(([value, label]) => (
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
            {Object.entries(USER_STATUS_LABELS).map(([value, label]) => (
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
    </form>
  );
}
