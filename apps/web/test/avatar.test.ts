import { describe, expect, it, vi } from "vitest";
import { avatarUrl, checkAvatarFile, initialOf } from "@/lib/avatar-file";
import { proxyAvatar } from "@/lib/avatar-proxy";

const USER_ID = "abcdefghij0123456789";
const client = { ipAddress: "192.0.2.10", userAgent: "test-agent" };
const baseUrl = "http://backend.test";

const image = (contentType: string, size = 10) =>
  new Response(new Uint8Array(size), { status: 200, headers: { "Content-Type": contentType } });

describe("proxyAvatar（GET /avatars/{userId}）", () => {
  it("セッションのトークンで backend を呼び、画像を返す", async () => {
    const fetchMock = vi.fn(async () => image("image/png"));
    const res = await proxyAvatar({
      baseUrl,
      userId: USER_ID,
      sessionToken: "session-token",
      client,
      fetch: fetchMock,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=300");
    expect((await res.arrayBuffer()).byteLength).toBe(10);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe(`http://backend.test/users/${USER_ID}/avatar`);
    expect(init.headers).toMatchObject({
      Authorization: "Bearer session-token",
      "X-Client-IP": "192.0.2.10",
    });
    expect(init.redirect).toBe("error");
  });

  it.each(["../me", "ABCDEFGHIJ0123456789", "short", `${USER_ID}/x`, "%2e%2e"])(
    "形式の違う ID（%s）は backend を呼ばずに 404",
    async (userId) => {
      const fetchMock = vi.fn();
      const res = await proxyAvatar({
        baseUrl,
        userId,
        sessionToken: "t",
        client,
        fetch: fetchMock,
      });
      expect(res.status).toBe(404);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("セッションの Cookie がなければ backend を呼ばずに 401", async () => {
    const fetchMock = vi.fn();
    const res = await proxyAvatar({
      baseUrl,
      userId: USER_ID,
      sessionToken: undefined,
      client,
      fetch: fetchMock,
    });
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["backend が 401", new Response(null, { status: 401 }), 401],
    ["backend が 404", new Response(null, { status: 404 }), 404],
    ["backend が 500", new Response(null, { status: 500 }), 404],
    ["画像以外の Content-Type", image("text/html"), 502],
    ["SVG", image("image/svg+xml"), 502],
    ["1MB を超える", image("image/png", 1024 * 1024 + 1), 502],
  ])("%s なら画像を返さない", async (_name, response, status) => {
    const res = await proxyAvatar({
      baseUrl,
      userId: USER_ID,
      sessionToken: "t",
      client,
      fetch: vi.fn(async () => response),
    });
    expect(res.status).toBe(status);
    expect(res.headers.get("Content-Type")).toBeNull();
  });

  it("接続できなければ 502", async () => {
    const res = await proxyAvatar({
      baseUrl,
      userId: USER_ID,
      sessionToken: "t",
      client,
      fetch: vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    });
    expect(res.status).toBe(502);
  });
});

describe("アイコンの画像ファイルの確認", () => {
  it("PNG・JPEG・WebP の 1MB までを受け付ける", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp"]) {
      expect(checkAvatarFile({ type, size: 1024 * 1024 })).toBeUndefined();
    }
  });
  it("ほかの形式・空のファイル・1MB を超えるものは受け付けない", () => {
    expect(checkAvatarFile({ type: "image/svg+xml", size: 10 })).toBe("unsupported_type");
    expect(checkAvatarFile({ type: "image/gif", size: 10 })).toBe("unsupported_type");
    expect(checkAvatarFile({ type: "image/png", size: 0 })).toBe("unsupported_type");
    expect(checkAvatarFile({ type: "image/png", size: 1024 * 1024 + 1 })).toBe("too_large");
  });
  it("頭文字と画像の URL", () => {
    expect(initialOf(" taro")).toBe("T");
    expect(initialOf("山田 太郎")).toBe("山");
    expect(initialOf("😀abc")).toBe("😀");
    expect(avatarUrl(USER_ID, null)).toBeUndefined();
    expect(avatarUrl(USER_ID, "2026-12-10T00:00:00.000Z")).toBe(
      `/avatars/${USER_ID}?v=2026-12-10T00%3A00%3A00.000Z`,
    );
  });
});
