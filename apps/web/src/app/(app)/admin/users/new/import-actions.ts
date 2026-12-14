"use server";

// 管理者設定 > ユーザー登録の「CSV」タブの操作。設計書: docs/spec/screen/user-import.md
// CSV の読み取りはここ（web のサーバー側）で行い、backend には行を JSON で送る（計画 004）。
// 権限の確認は backend が行う（normal が呼んでも 403 になる）。
import { revalidatePath } from "next/cache";
import {
  FILE_MESSAGES,
  importResultSchema,
  importRowsSchema,
  importValidationSchema,
  readUserCsv,
  rowIssueMessages,
  toApiRows,
  USER_CSV_MAX_BYTES,
  type ImportResult,
  type ImportRow,
} from "@/lib/admin/user-import";
import { redirectIfUnauthenticated } from "@/lib/me";
import { api } from "@/lib/session";

const FAILED = "処理できませんでした。時間をおいて、もう一度お試しください。";
const CHANGED =
  "登録できませんでした。誤りのある行を確かめ、CSV を直して、もう一度読み込んでください。";

export type CheckResult =
  | { ok: true; rows: ImportRow[]; issues: Record<number, string[]> }
  | { ok: false; message: string };

export type ImportActionResult =
  | { ok: true; data: Pick<ImportResult, "invitationFailures"> & { count: number } }
  | { ok: false; message: string; issues?: Record<number, string[]> };

/** CSV のファイルを読み取り、行を確かめる（何も登録しない） */
export async function checkUserCsv(formData: FormData): Promise<CheckResult> {
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, message: FILE_MESSAGES.unreadable };
  // 読む前に大きさを確かめる
  if (file.size > USER_CSV_MAX_BYTES) return { ok: false, message: FILE_MESSAGES.tooLarge };
  const read = readUserCsv(new Uint8Array(await file.arrayBuffer()));
  if (!read.ok) return read;

  const res = await api("/user-import-validations", {
    method: "POST",
    body: { rows: toApiRows(read.rows) },
    withSession: true,
    schema: importValidationSchema,
  });
  redirectIfUnauthenticated(res);
  if (res.ok) return { ok: true, rows: read.rows, issues: {} };
  const issues = res.code === "VALIDATION_ERROR" ? rowIssueMessages(res.details) : undefined;
  return issues ? { ok: true, rows: read.rows, issues } : { ok: false, message: FAILED };
}

/** 確認した行で、全員をまとめて登録する（backend が確かめ直す） */
export async function importUsers(input: unknown): Promise<ImportActionResult> {
  const rows = importRowsSchema.safeParse(input);
  if (!rows.success) return { ok: false, message: FAILED };
  const res = await api("/user-imports", {
    method: "POST",
    body: { rows: toApiRows(rows.data) },
    withSession: true,
    schema: importResultSchema,
  });
  redirectIfUnauthenticated(res);
  if (res.ok) {
    revalidatePath("/admin/users");
    return {
      ok: true,
      data: { count: res.data.users.length, invitationFailures: res.data.invitationFailures },
    };
  }
  const issues = res.code === "VALIDATION_ERROR" ? rowIssueMessages(res.details) : undefined;
  return issues ? { ok: false, message: CHANGED, issues } : { ok: false, message: FAILED };
}
