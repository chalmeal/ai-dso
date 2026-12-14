// セッションの Cookie の読み書きと、利用者の情報を付けた backend の呼び出し（ADR-018）。
// トークンは HttpOnly の Cookie にだけ入れ、画面の HTML・JavaScript には渡さない。
import "server-only";
import { cookies, headers } from "next/headers";
import { getConfig } from "@/config";
import { callBackend, type BackendRequest, type BackendResult } from "@/lib/backend";
import { clientIpFromForwardedFor } from "@/lib/client-ip";
import { MFA_COOKIE, MFA_DESTINATION_COOKIE, SESSION_COOKIE } from "@/lib/cookie-names";
import { logger } from "@/lib/logger";

const USER_AGENT_MAX_LENGTH = 512;

const cookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
} as const;

export async function getSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, { ...cookieOptions, expires: expiresAt });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete({ name: SESSION_COOKIE, ...cookieOptions });
}

export interface MfaPending {
  challengeToken: string;
  maskedEmail: string | undefined;
}

export async function getMfaPending(): Promise<MfaPending | undefined> {
  const store = await cookies();
  const challengeToken = store.get(MFA_COOKIE)?.value;
  if (!challengeToken) return undefined;
  return { challengeToken, maskedEmail: store.get(MFA_DESTINATION_COOKIE)?.value };
}

export async function setMfaCookies(
  challengeToken: string,
  maskedEmail: string,
  expiresAt: Date,
): Promise<void> {
  const store = await cookies();
  store.set(MFA_COOKIE, challengeToken, { ...cookieOptions, expires: expiresAt });
  store.set(MFA_DESTINATION_COOKIE, maskedEmail, { ...cookieOptions, expires: expiresAt });
}

export async function clearMfaCookies(): Promise<void> {
  const store = await cookies();
  store.delete({ name: MFA_COOKIE, ...cookieOptions });
  store.delete({ name: MFA_DESTINATION_COOKIE, ...cookieOptions });
}

/** 利用者の IP アドレスと User-Agent（backend に X-Client-IP・X-Client-User-Agent で渡す） */
async function clientInfo() {
  const list = await headers();
  const userAgent = list.get("user-agent");
  return {
    ipAddress: clientIpFromForwardedFor(
      list.get("x-forwarded-for"),
      getConfig().TRUSTED_PROXY_COUNT,
    ),
    userAgent: userAgent ? userAgent.slice(0, USER_AGENT_MAX_LENGTH) : null,
  };
}

/**
 * backend の API を呼ぶ。利用者の IP アドレス・User-Agent を付ける。
 * withSession が true なら、Cookie のセッショントークンを Authorization で渡す。
 */
export async function api<T = undefined>(
  path: string,
  request: Omit<BackendRequest<T>, "client" | "sessionToken"> & { withSession?: boolean } = {},
): Promise<BackendResult<T>> {
  const { withSession, ...rest } = request;
  return callBackend<T>(
    {
      baseUrl: getConfig().BACKEND_URL,
      onError: (error) =>
        logger.warn("backend request failed", {
          path,
          error: error instanceof Error ? error.name : "unknown",
        }),
    },
    path,
    {
      ...rest,
      client: await clientInfo(),
      sessionToken: withSession ? await getSessionToken() : undefined,
    },
  );
}
