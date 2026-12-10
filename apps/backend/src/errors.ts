// エラーレスポンスの形式と共通エラーコード（docs/spec/api/errors.md）と、API 固有のエラーコード（各 API の設計書）。
// エラーメッセージに内部情報（スタックトレース・SQL・例外クラス名など）を含めない。
import type { ContentfulStatusCode } from "hono/utils/http-status";

// 共通エラーコードを先に並べる（codeFromStatus は先に見つかったものを返すため）
export const errorStatus = {
  UNAUTHENTICATED: 401,
  PERMISSION_DENIED: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  // API 固有のエラーコード
  MFA_CODE_INVALID: 400,
  MFA_CHALLENGE_INVALID: 401,
  MFA_RESEND_LIMIT_EXCEEDED: 429,
  MFA_SETTING_LOCKED: 409,
  TOKEN_INVALID: 400,
  CURRENT_PASSWORD_INCORRECT: 400,
  EMAIL_ALREADY_USED: 409,
  SELF_MODIFICATION_FORBIDDEN: 409,
  INVALID_STATUS_TRANSITION: 409,
  USER_NOT_INVITED: 409,
  PAYLOAD_TOO_LARGE: 413,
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
  MFA_CODE_INVALID: "確認コードが正しくないか、有効期限が切れています",
  MFA_CHALLENGE_INVALID: "確認の有効期限が切れました。もう一度ログインしてください",
  MFA_RESEND_LIMIT_EXCEEDED: "確認コードの再送の上限に達しました。もう一度ログインしてください",
  MFA_SETTING_LOCKED: "多要素認証の設定は変更できません",
  TOKEN_INVALID: "リンクが正しくないか、有効期限が切れています",
  CURRENT_PASSWORD_INCORRECT: "現在のパスワードが正しくありません",
  EMAIL_ALREADY_USED: "このメールアドレスはすでに使われています",
  SELF_MODIFICATION_FORBIDDEN: "自分自身のロールの変更・無効化はできません",
  INVALID_STATUS_TRANSITION: "この状態には変更できません",
  USER_NOT_INVITED: "招待中のユーザーではありません",
  PAYLOAD_TOO_LARGE: "リクエストのサイズが大きすぎます",
};

export interface ErrorBody {
  error: {
    code: string;
    message: string;
    details: unknown[];
  };
}

export interface AppErrorOptions {
  message?: string;
  details?: unknown[];
  /** レスポンスに付けるヘッダー（例: 429 の Retry-After） */
  headers?: Record<string, string>;
}

/** API の処理の中で、共通形式のエラーを返すために投げる */
export class AppError extends Error {
  readonly details: unknown[];
  readonly headers: Record<string, string>;

  constructor(
    readonly code: ErrorCode,
    options: AppErrorOptions = {},
  ) {
    super(options.message ?? defaultMessages[code]);
    this.name = "AppError";
    this.details = options.details ?? [];
    this.headers = options.headers ?? {};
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

/** 429 RATE_LIMITED（Retry-After ヘッダー付き）を作る */
export function rateLimited(retryAfterSeconds: number, code: ErrorCode = "RATE_LIMITED"): AppError {
  return new AppError(code, {
    headers: { "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))) },
  });
}
