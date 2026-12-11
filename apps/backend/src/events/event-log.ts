// イベントログの記録（docs/spec/db/tables/event_logs.md、docs/spec/feature/logs.md）。
// 開始時に started の行を作り、終わったら succeeded か failed に変える（終了日時を入れる）。
// message・detail には概要と件数だけを入れる。スタックトレース・SQL・秘密の値・個人情報は入れない。
import type { Prisma } from "../generated/prisma/client.js";
import type { Db } from "../db.js";

export const EVENT_TYPES = ["batch", "webhook", "system"] as const;
export const EVENT_STATUSES = ["started", "succeeded", "failed"] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export interface EventResult {
  status: "succeeded" | "failed";
  message: string;
  detail?: Prisma.InputJsonObject | undefined;
}

/** イベントの開始を記録し、行の ID を返す */
export async function startEvent(
  db: Pick<Db, "eventLog">,
  eventType: EventType,
  name: string,
  now: Date,
): Promise<bigint> {
  const row = await db.eventLog.create({
    data: { eventType, name, status: "started", startedAt: now, createdAt: now },
    select: { id: true },
  });
  return row.id;
}

/** イベントの結果を記録する。実行中（started）の行だけを変える */
export async function finishEvent(
  db: Pick<Db, "eventLog">,
  id: bigint,
  result: EventResult,
  now: Date,
): Promise<void> {
  await db.eventLog.updateMany({
    where: { id, status: "started" },
    data: {
      status: result.status,
      message: result.message,
      ...(result.detail ? { detail: result.detail } : {}),
      finishedAt: now,
    },
  });
}
