// 一覧の API の共通の入力（docs/spec/api/conventions.md のページング）と期間の確認。
import { z } from "zod";
import { days } from "./auth/constants.js";
import { validationError } from "./validation.js";

/** ページ（1 以上）と 1 ページの件数（1〜100、既定 20） */
export const pagingSchema = {
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
};

export function pagingArgs(page: number, perPage: number) {
  return { skip: (page - 1) * perPage, take: perPage };
}

/** 期間の検索で受け付ける日時（ISO 8601、タイムゾーンの指定が必要） */
export const dateTimeSchema = z.iso.datetime({ offset: true });

const DEFAULT_RANGE_DAYS = 7;
const MAX_RANGE_DAYS = 366;

/**
 * 期間を決める（from を含み、to を含まない）。既定は to が現在、from が to の 7 日前。
 * to が from より後でない、または 366 日を超えるときは VALIDATION_ERROR。
 */
export function resolveRange(from: string | undefined, to: string | undefined, now: Date) {
  const end = to ? new Date(to) : now;
  const start = from ? new Date(from) : new Date(end.getTime() - days(DEFAULT_RANGE_DAYS));
  if (end.getTime() <= start.getTime()) {
    throw validationError([{ field: "to", reason: "before_from" }]);
  }
  if (end.getTime() - start.getTime() > days(MAX_RANGE_DAYS)) {
    throw validationError([{ field: "to", reason: "range_too_long" }]);
  }
  return { start, end };
}
