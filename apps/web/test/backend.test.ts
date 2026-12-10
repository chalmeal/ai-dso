import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { callBackend, fetchBackendHealth } from "@/lib/backend";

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

describe("callBackend", () => {
  it("セッショントークン・クライアントの情報をヘッダーに付け、成功のボディを検証して返す", async () => {
    const fetchMock = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>(async () =>
      jsonResponse({ name: "taro" }),
    );
    const result = await callBackend(
      { baseUrl, fetch: fetchMock as unknown as typeof fetch },
      "/me",
      {
        sessionToken: "session-token",
        client: { ipAddress: "203.0.113.5", userAgent: "UA" },
        schema: z.object({ name: z.string() }),
      },
    );
    expect(result).toEqual({ ok: true, status: 200, data: { name: "taro" } });
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(String(url)).toBe("http://backend.test/me");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer session-token",
      "X-Client-IP": "203.0.113.5",
      "X-Client-User-Agent": "UA",
    });
    expect(init.redirect).toBe("error");
  });

  it("POST はボディを JSON で送る", async () => {
    const fetchMock = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>(
      async () => new Response(null, { status: 204 }),
    );
    const result = await callBackend(
      { baseUrl, fetch: fetchMock as unknown as typeof fetch },
      "/x",
      {
        method: "POST",
        body: { a: 1 },
      },
    );
    expect(result).toEqual({ ok: true, status: 204, data: undefined });
    const init = (fetchMock.mock.calls[0] as [URL, RequestInit])[1];
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toMatchObject({ "Content-Type": "application/json" });
  });

  it("共通エラー形式ならコードと details を返す", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        { error: { code: "MFA_CODE_INVALID", message: "x", details: [{ remainingAttempts: 3 }] } },
        400,
      ),
    );
    await expect(callBackend({ baseUrl, fetch: fetchMock }, "/x")).resolves.toEqual({
      ok: false,
      status: 400,
      code: "MFA_CODE_INVALID",
      details: [{ remainingAttempts: 3 }],
    });
  });

  it("通信の失敗・想定外の応答は NETWORK_ERROR", async () => {
    const failing = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(callBackend({ baseUrl, fetch: failing }, "/x")).resolves.toMatchObject({
      ok: false,
      code: "NETWORK_ERROR",
    });
    const html = vi.fn(async () => new Response("<html>", { status: 502 }));
    await expect(callBackend({ baseUrl, fetch: html }, "/x")).resolves.toMatchObject({
      ok: false,
      status: 502,
      code: "NETWORK_ERROR",
    });
  });
});
