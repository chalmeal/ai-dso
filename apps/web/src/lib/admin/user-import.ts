// CSV でのユーザーの登録（ファイルの読み取り・行の誤りのメッセージ）。画面と Server Action で使う。
// 設計書: docs/spec/screen/user-import.md、docs/spec/api/users/create-user-import-validation.md
// 行の中身（ユーザー名・メールアドレス・ロール）は backend が確かめる。ここでは CSV の形だけを確かめる。
import { z } from "zod";
import { decodeCsv } from "@/lib/csv/decode";
import { parseCsv } from "@/lib/csv/parse";
import { adminUserSchema } from "@/lib/admin/schemas";

export const USER_CSV_MAX_BYTES = 256 * 1024;
export const USER_CSV_MAX_ROWS = 100;
export const USER_CSV_HEADER = ["ユーザー名", "メールアドレス", "ロール"] as const;

/** CSV のロールの書き方と、API の値 */
const ROLE_VALUES: Record<string, "admin" | "normal"> = { 管理者: "admin", 一般: "normal" };

/**
 * 送る値の長さの上限。上限を超える値は誤りなので、誤りのままになる長さで切り、
 * backend の JSON のボディの上限（64KB）に収める
 */
const SEND_LENGTH = { name: 51, email: 255, role: 20 } as const;

export const FILE_MESSAGES = {
  tooLarge: "ファイルが大きすぎます。256KB 以内の CSV を選んでください。",
  unreadable:
    "ファイルを読み取れませんでした。UTF-8 か Shift_JIS で保存した CSV を選んでください。",
  header: "1 行目の見出しを「ユーザー名,メールアドレス,ロール」にしてください。",
  empty: "登録するユーザーが書かれていません。2 行目から 1 行に 1 人を書いてください。",
  tooMany: "1 回に登録できるのは 100 件までです。ファイルを分けてください。",
} as const;

export const malformedMessage = (line: number) =>
  `${line} 行目の形式が正しくありません。カンマ区切りで 3 列を書いてください。`;

/** 読み込んだ 1 行（API に送る値と、画面に表示するロールの書き方） */
export const importRowSchema = z.strictObject({
  line: z.number().int().min(2).max(100_000),
  name: z.string().max(SEND_LENGTH.name),
  email: z.string().max(SEND_LENGTH.email),
  role: z.string().max(SEND_LENGTH.role),
  roleLabel: z.string().max(SEND_LENGTH.role),
});
export type ImportRow = z.infer<typeof importRowSchema>;

export const importRowsSchema = z.array(importRowSchema).min(1).max(USER_CSV_MAX_ROWS);

export type UserCsvResult = { ok: true; rows: ImportRow[] } | { ok: false; message: string };

/** 先頭から指定した文字数（コードポイント）までにする */
function truncate(value: string, length: number): string {
  const chars = Array.from(value);
  return chars.length > length ? chars.slice(0, length).join("") : value;
}

/** CSV のファイルを読み取り、登録する行にする */
export function readUserCsv(bytes: Uint8Array): UserCsvResult {
  if (bytes.byteLength > USER_CSV_MAX_BYTES) return { ok: false, message: FILE_MESSAGES.tooLarge };
  const text = decodeCsv(bytes);
  if (text === undefined || text.trim() === "") {
    return { ok: false, message: FILE_MESSAGES.unreadable };
  }
  const parsed = parseCsv(text);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.line === 1 ? FILE_MESSAGES.header : malformedMessage(parsed.line),
    };
  }
  const [header, ...records] = parsed.records;
  const headerMatches =
    header?.line === 1 &&
    header.fields.length === USER_CSV_HEADER.length &&
    header.fields.every((field, i) => field.trim() === USER_CSV_HEADER[i]);
  if (!headerMatches) return { ok: false, message: FILE_MESSAGES.header };
  if (records.length === 0) return { ok: false, message: FILE_MESSAGES.empty };
  if (records.length > USER_CSV_MAX_ROWS) return { ok: false, message: FILE_MESSAGES.tooMany };

  const rows: ImportRow[] = [];
  for (const record of records) {
    if (record.fields.length !== USER_CSV_HEADER.length) {
      return { ok: false, message: malformedMessage(record.line) };
    }
    const [name = "", email = "", role = ""] = record.fields.map((field) => field.trim());
    const roleLabel = truncate(role, SEND_LENGTH.role);
    rows.push({
      line: record.line,
      name: truncate(name, SEND_LENGTH.name),
      email: truncate(email, SEND_LENGTH.email),
      role: ROLE_VALUES[role] ?? roleLabel,
      roleLabel,
    });
  }
  return { ok: true, rows };
}

/** API に送る行（画面に表示するためだけの値は送らない） */
export function toApiRows(rows: readonly ImportRow[]) {
  return rows.map(({ line, name, email, role }) => ({ line, name, email, role }));
}

const ISSUE_MESSAGES: Record<string, string> = {
  "name:invalid": "ユーザー名を 1〜50 文字で入力してください。",
  "email:invalid": "メールアドレスを正しい形式で、254 文字以内で入力してください。",
  "email:duplicate_in_file": "ファイルの中に、同じメールアドレスの行がほかにもあります。",
  "email:already_used": "このメールアドレスはすでに使われています。",
  "role:invalid": "ロールは「管理者」か「一般」を入力してください。",
};

const rowIssueSchema = z.object({
  line: z.number(),
  field: z.string(),
  reason: z.string(),
});

/**
 * VALIDATION_ERROR の details から、行ごとの誤りのメッセージを作る。
 * 行の誤りとして読めないとき（ボディの形の誤りなど）は undefined
 */
export function rowIssueMessages(details: unknown[]): Record<number, string[]> | undefined {
  const result: Record<number, string[]> = {};
  for (const detail of details) {
    const issue = rowIssueSchema.safeParse(detail);
    if (!issue.success) return undefined;
    const message = ISSUE_MESSAGES[`${issue.data.field}:${issue.data.reason}`];
    if (!message) return undefined;
    (result[issue.data.line] ??= []).push(message);
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export const importValidationSchema = z.object({ count: z.number() });

export const importResultSchema = z.object({
  users: z.array(adminUserSchema),
  invitationFailures: z.array(z.object({ line: z.number(), id: z.string(), email: z.string() })),
});
export type ImportResult = z.infer<typeof importResultSchema>;
