"use client";

// 日時を利用者のタイムゾーン（ブラウザの設定）で YYYY/MM/DD HH:mm で表示する。
// サーバーではタイムゾーンが分からないため、サーバーの描画では空にし、ブラウザで表示する。
import { useSyncExternalStore } from "react";
import { formatDateTime } from "@/lib/datetime";

const subscribe = () => () => {};

export function LocalDateTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    subscribe,
    () => formatDateTime(iso),
    () => "",
  );
  return <time dateTime={iso}>{text}</time>;
}
