// backend を呼び出すクライアント。サーバー側だけで使う（BACKEND_URL はブラウザに渡さない。ADR-010）。
import "server-only";
import { z } from "zod";

export type BackendHealth = "ok" | "unavailable";

const healthSchema = z.object({ status: z.enum(["ok", "unavailable"]) });

export interface BackendClientOptions {
  baseUrl: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  onError?: (error: unknown) => void;
}

/** backend の GET /health を呼び、状態を返す。呼び出しに失敗したら unavailable とする */
export async function fetchBackendHealth({
  baseUrl,
  fetch: fetchImpl = fetch,
  timeoutMs = 3000,
  onError,
}: BackendClientOptions): Promise<BackendHealth> {
  try {
    const res = await fetchImpl(new URL("/health", baseUrl), {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return "unavailable";
    return healthSchema.parse(await res.json()).status;
  } catch (error) {
    onError?.(error);
    return "unavailable";
  }
}

/** backend の共通エラー形式（docs/spec/api/errors.md） */
const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.unknown()),
  }),
});

export type BackendResult<T> =
  | { ok: true; status: number; data: T }
  | {
      ok: false;
      status: number;
      /** backend のエラーコード。通信の失敗・想定外の応答は NETWORK_ERROR */
      code: string;
      details: unknown[];
    };

export interface BackendRequest<T> {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** JSON にして送る。FormData はそのまま multipart/form-data で送る（アイコンのアップロード） */
  body?: unknown;
  /** セッショントークン（Authorization: Bearer で渡す） */
  sessionToken?: string | undefined;
  /** 成功のときのボディの形。204 などボディがないときは省略する */
  schema?: z.ZodType<T>;
  /** 利用者の IP アドレスと User-Agent（backend の監査ログ・回数制限に使う） */
  client?: { ipAddress: string | null; userAgent: string | null };
}

/**
 * backend の API を呼ぶ。例外は投げず、結果を返す。
 * トークンなどの値はログに出さない（呼び出し元でもエラーコードだけを扱う）。
 */
export async function callBackend<T = undefined>(
  options: BackendClientOptions,
  path: string,
  request: BackendRequest<T> = {},
): Promise<BackendResult<T>> {
  const { baseUrl, fetch: fetchImpl = fetch, timeoutMs = 10_000, onError } = options;
  const headers: Record<string, string> = { Accept: "application/json" };
  const isForm = request.body instanceof FormData;
  // multipart の区切り（boundary）は fetch が Content-Type に付けるため、FormData のときは指定しない
  if (request.body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (request.sessionToken) headers.Authorization = `Bearer ${request.sessionToken}`;
  if (request.client?.ipAddress) headers["X-Client-IP"] = request.client.ipAddress;
  if (request.client?.userAgent) headers["X-Client-User-Agent"] = request.client.userAgent;

  try {
    const res = await fetchImpl(new URL(path, baseUrl), {
      method: request.method ?? "GET",
      headers,
      body: isForm
        ? (request.body as FormData)
        : request.body !== undefined
          ? JSON.stringify(request.body)
          : null,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      if (!request.schema) return { ok: true, status: res.status, data: undefined as T };
      return { ok: true, status: res.status, data: request.schema.parse(await res.json()) };
    }
    const parsed = errorSchema.safeParse(await res.json().catch(() => null));
    if (!parsed.success) {
      return { ok: false, status: res.status, code: "NETWORK_ERROR", details: [] };
    }
    return {
      ok: false,
      status: res.status,
      code: parsed.data.error.code,
      details: parsed.data.error.details,
    };
  } catch (error) {
    onError?.(error);
    return { ok: false, status: 0, code: "NETWORK_ERROR", details: [] };
  }
}
