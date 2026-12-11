// 利用者のアイコンの画像。セッションの Cookie で backend の GET /users/{userId}/avatar を呼んで返す。
// 設計書: docs/spec/screen/layout.md「利用者のアイコンの画像」
import { headers } from "next/headers";
import { getConfig } from "@/config";
import { proxyAvatar } from "@/lib/avatar-proxy";
import { clientIpFromForwardedFor } from "@/lib/client-ip";
import { getSessionToken } from "@/lib/session";

const USER_AGENT_MAX_LENGTH = 512;

export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const config = getConfig();
  const list = await headers();
  return proxyAvatar({
    baseUrl: config.BACKEND_URL,
    userId,
    sessionToken: await getSessionToken(),
    client: {
      ipAddress: clientIpFromForwardedFor(list.get("x-forwarded-for"), config.TRUSTED_PROXY_COUNT),
      userAgent: list.get("user-agent")?.slice(0, USER_AGENT_MAX_LENGTH) ?? null,
    },
  });
}
