import { describe, expect, it } from "vitest";
import { healthRoute } from "../src/routes/health.js";
import { memoryLogger, testApp } from "./helpers.js";

describe("GET /health", () => {
  it("DB に接続できれば 200 と status: ok を返す", async () => {
    const { app } = testApp({ ping: async () => {} });
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("DB に接続できなければ 503 を返し、エラー内容はレスポンスに含めずログにだけ出す", async () => {
    const secret = "connect ECONNREFUSED db:5432 password=should-not-leak";
    const { app, lines } = testApp({
      ping: async () => {
        throw new Error(secret);
      },
    });
    const res = await app.request("/health");
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ status: "unavailable" });
    expect(text).not.toContain("ECONNREFUSED");
    expect(lines.some((l) => l.includes("health check failed"))).toBe(true);
  });

  it("DB が応答しなければタイムアウトして 503 を返す", async () => {
    const { logger } = memoryLogger();
    const route = healthRoute(() => new Promise(() => {}), logger, 20);
    const res = await route.request("/");
    expect(res.status).toBe(503);
  });
});
