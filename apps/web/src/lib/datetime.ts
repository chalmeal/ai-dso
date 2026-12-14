// 日時の表示。画面では利用者のタイムゾーン（ブラウザの設定）で表示する。

/** ISO 8601 の日時を YYYY/MM/DD HH:mm にする。timeZone を省くと実行環境のタイムゾーン */
export function formatDateTime(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}/${get("month")}/${get("day")} ${get("hour")}:${get("minute")}`;
}

/** YYYY-MM-DD（リリース情報の日付）を YYYY/MM/DD にする */
export function formatDate(date: string): string {
  return date.replaceAll("-", "/");
}
