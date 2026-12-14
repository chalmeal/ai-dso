// 一覧の画面の URL のクエリ。検索の条件は URL に入れ、ブラウザの戻る・再読み込みで条件を保つ。
// 決めた項目だけを backend に渡す（値の検証は backend が行い、不正なら VALIDATION_ERROR の表示にする）。

export type SearchParams = Record<string, string | string[] | undefined>;

/** 1 つの項目の長さの上限（これを超える値は渡さない） */
const MAX_VALUE_LENGTH = 300;

/** 決めた項目の、空でない値だけを取り出す */
export function pickQuery(params: SearchParams, keys: readonly string[]): Record<string, string> {
  const picked: Record<string, string> = {};
  for (const key of keys) {
    const raw = params[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value && value.length <= MAX_VALUE_LENGTH) picked[key] = value;
  }
  return picked;
}

/** クエリの文字列（先頭の ? を含む。空なら空文字） */
export function toQueryString(query: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const USER_QUERY_KEYS = ["q", "role", "status", "page", "perPage", "sort"] as const;
export const AUDIT_QUERY_KEYS = [
  "from",
  "to",
  "actorUserId",
  "action",
  "result",
  "page",
  "perPage",
] as const;
export const EVENT_QUERY_KEYS = ["from", "to", "eventType", "status", "page", "perPage"] as const;

/** 表示するページの番号（前後 1 ページと最初・最後。間は省略の記号） */
export function pageWindow(page: number, lastPage: number): (number | "gap")[] {
  const pages = new Set([1, lastPage, page - 1, page, page + 1]);
  const sorted = [...pages].filter((n) => n >= 1 && n <= lastPage).sort((a, b) => a - b);
  const result: (number | "gap")[] = [];
  sorted.forEach((n, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && n - prev > 1) result.push("gap");
    result.push(n);
  });
  return result;
}

export type SortKey = "name" | "lastLoginAt" | "createdAt";

/** 列見出しを押したときの並び順（同じ列なら昇順と降順を入れ替える。日時は新しい順から） */
export function nextSort(current: string, key: SortKey): string {
  if (current === key) return `-${key}`;
  if (current === `-${key}`) return key;
  return key === "name" ? key : `-${key}`;
}
