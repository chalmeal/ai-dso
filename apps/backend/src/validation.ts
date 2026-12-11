// リクエストの入力チェック（zod）。失敗したら共通形式の VALIDATION_ERROR にする（ASVS V2）。
// details には項目名と理由だけを入れ、入力された値は入れない。
import { zValidator } from "@hono/zod-validator";
import type { z } from "zod";
import { AppError } from "./errors.js";

export interface FieldIssue {
  field: string;
  reason: string;
}

export function validationError(issues: FieldIssue[]): AppError {
  return new AppError("VALIDATION_ERROR", { details: issues });
}

function toIssues(error: {
  issues: readonly { path: readonly PropertyKey[]; code: string }[];
}): FieldIssue[] {
  return error.issues.map((issue) => ({
    field: issue.path.map(String).join("."),
    reason: issue.code,
  }));
}

/** JSON のボディを検証する */
export function jsonBody<T extends z.ZodType>(schema: T) {
  return zValidator("json", schema, (result) => {
    if (!result.success) throw validationError(toIssues(result.error));
  });
}

/** クエリパラメータを検証する */
export function queryParams<T extends z.ZodType>(schema: T) {
  return zValidator("query", schema, (result) => {
    if (!result.success) throw validationError(toIssues(result.error));
  });
}

/** パスのパラメータを検証する */
export function pathParams<T extends z.ZodType>(schema: T) {
  return zValidator("param", schema, (result) => {
    if (!result.success) throw validationError(toIssues(result.error));
  });
}
