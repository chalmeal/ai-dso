// エラーレスポンスの形式と共通エラーコード（docs/spec/api/errors.md）。
// エラーメッセージに内部情報（スタックトレース・SQL・例外クラス名など）を含めない。
import type { ContentfulStatusCode } from "hono/utils/http-status";

export const errorStatus = {
  UNAUTHENTICATED: 401,
  PERMISSION_DENIED: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
} as const satisfies Record<string, ContentfulStatusCode>;

export type ErrorCode = keyof typeof errorStatus;

export const defaultMessages: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "認証されていないか、認証情報が無効です",
  PERMISSION_DENIED: "この操作を行う権限がありません",
  NOT_FOUND: "対象のリソースが存在しません",
  VALIDATION_ERROR: "入力値が不正です",
  CONFLICT: "リソースの状態と矛盾する操作です",
  RATE_LIMITED: "リクエスト数の上限を超えました",
  INTERNAL_ERROR: "サーバー内部でエラーが発生しました",
};

export interface ErrorBody {
  error: {
    code: string;
    message: string;
    details: unknown[];
  };
}

/** API の処理の中で、共通形式のエラーを返すために投げる */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string = defaultMessages[code],
    readonly details: unknown[] = [],
  ) {
    super(message);
    this.name = "AppError";
  }

  get status(): ContentfulStatusCode {
    return errorStatus[this.code];
  }
}

export function errorBody(
  code: ErrorCode,
  message = defaultMessages[code],
  details: unknown[] = [],
): ErrorBody {
  return { error: { code, message, details } };
}

/** HTTP ステータスから共通エラーコードを決める（Hono の HTTPException 用） */
export function codeFromStatus(status: number): ErrorCode {
  const found = (Object.keys(errorStatus) as ErrorCode[]).find(
    (code) => errorStatus[code] === status,
  );
  return found ?? "INTERNAL_ERROR";
}
