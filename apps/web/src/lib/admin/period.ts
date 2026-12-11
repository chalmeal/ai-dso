// 期間の入力（datetime-local）と API の日時（UTC の ISO 8601）の変換と確認。
// datetime-local の値は利用者のタイムゾーン（ブラウザの設定）の日時として扱う。

export const PERIOD_MESSAGE = "期間を正しく入力してください。期間は 366 日以内で指定してください。";

const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_RANGE_DAYS = 7;
const MAX_RANGE_DAYS = 366;

/** datetime-local の値（YYYY-MM-DDTHH:mm）を UTC の ISO 8601 にする。不正なら undefined */
export function localInputToIso(value: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** ISO 8601 の日時を datetime-local の値（実行環境のタイムゾーン）にする。不正なら空文字 */
export function isoToLocalInput(iso: string | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * 期間を確かめる（空の項目は既定の値として扱う: 終了は現在、開始は終了の 7 日前）。
 * 正しければ API に渡す値（空の項目は undefined）を返す。
 */
export function checkPeriod(
  fromInput: string,
  toInput: string,
  now: Date,
): { ok: true; from: string | undefined; to: string | undefined } | { ok: false } {
  const from = fromInput ? localInputToIso(fromInput) : undefined;
  const to = toInput ? localInputToIso(toInput) : undefined;
  if ((fromInput && !from) || (toInput && !to)) return { ok: false };
  const end = to ? new Date(to).getTime() : now.getTime();
  const start = from ? new Date(from).getTime() : end - DEFAULT_RANGE_DAYS * DAY_MS;
  if (end <= start || end - start > MAX_RANGE_DAYS * DAY_MS) return { ok: false };
  return { ok: true, from, to };
}
