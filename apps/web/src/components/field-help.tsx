"use client";

// 入力欄のラベルの横に置く説明のアイコン。クリック（タップ）で吹き出しに説明を表示する。
// Tooltip（マウスを乗せたとき・フォーカスで開く）ではなく Popover を使い、クリックとタップで開けるようにする。
import { CircleHelpIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function FieldHelp({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground"
          aria-label={`${label}の説明`}
        >
          <CircleHelpIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-64 text-xs leading-relaxed">
        {children}
      </PopoverContent>
    </Popover>
  );
}
