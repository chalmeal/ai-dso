// web の Route Handler GET /avatars/{userId} の中身。セッションの Cookie で backend の
// GET /users/{userId}/avatar を呼び、画像を返す（ブラウザに backend を直接呼ばせない。ADR-010）。
// 設計書: docs/spec/screen/layout.md「利用者のアイコンの画像」
import "server-only";
import { AVATAR_MAX_BYTES } from "@/lib/avatar-file";
import { USER_ID_PATTERN } from "@/lib/user-id";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export interface AvatarProxyOptions {
  baseUrl: string;
  userId: string;
  sessionToken: string | undefined;
  client: { ipAddress: string | null; userAgent: string | null };
  fetch?: typeof fetch;
  timeoutMs?: number;
}

const empty = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function proxyAvatar({
  baseUrl,
  userId,
  sessionToken,
  client,
  fetch: fetchImpl = fetch,
  timeoutMs = 10_000,
}: AvatarProxyOptions): Promise<Response> {
  // 形式の違う ID は backend に渡さない（パスの組み立てに使わせない）
  if (!USER_ID_PATTERN.test(userId)) return empty(404);
  if (!sessionToken) return empty(401);

  const headers: Record<string, string> = { Authorization: `Bearer ${sessionToken}` };
  if (client.ipAddress) headers["X-Client-IP"] = client.ipAddress;
  if (client.userAgent) headers["X-Client-User-Agent"] = client.userAgent;
  try {
    const res = await fetchImpl(new URL(`/users/${userId}/avatar`, baseUrl), {
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 401) return empty(401);
    if (!res.ok) return empty(404);
    // 画像の形式は backend が決めたものだけを許す（想定外の Content-Type は返さない）
    const contentType = res.headers.get("content-type") ?? "";
    if (!IMAGE_TYPES.has(contentType)) return empty(502);
    const body = await res.arrayBuffer();
    if (body.byteLength > AVATAR_MAX_BYTES) return empty(502);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
        // URL に更新日時（?v=）が付くため、ブラウザに短時間キャッシュさせる。共有のキャッシュには置かない
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return empty(502);
  }
}
