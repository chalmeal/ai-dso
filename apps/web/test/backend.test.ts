import { describe, expect, it, vi } from "vitest";
import { fetchBackendHealth } from "@/lib/backend";

const baseUrl = "http://backend.test";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("fetchBackendHealth", () => {
  it("backend の /health を呼び、ok を返す", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ status: "ok" }));
    await expect(fetchBackendHealth({ baseUrl, fetch: fetchMock })).resolves.toBe("ok");
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe("http://backend.test/health");
  });

  it("503 なら unavailable を返す", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ status: "unavailable" }, 503));
    await expect(fetchBackendHealth({ baseUrl, fetch: fetchMock })).resolves.toBe("unavailable");
  });

  it("想定外のレスポンスなら unavailable を返す", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ unexpected: true }));
    const onError = vi.fn();
    await expect(fetchBackendHealth({ baseUrl, fetch: fetchMock, onError })).resolves.toBe(
      "unavailable",
    );
    expect(onError).toHaveBeenCalledOnce();
  });

  it("接続できなければ unavailable を返す", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(fetchBackendHealth({ baseUrl, fetch: fetchMock })).resolves.toBe("unavailable");
  });
});
