import { HTTPException } from "hono/http-exception";
import { describe, expect, it } from "vitest";
import { AppError, type ErrorBody } from "../src/errors.js";
import { testApp } from "./helpers.js";

describe("共通エラー形式（docs/spec/api/errors.md）", () => {
  it("存在しないパスは 404 NOT_FOUND を返す", async () => {
    const { app } = testApp();
    const res = await app.request("/no-such-path");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: "NOT_FOUND", message: expect.any(String), details: [] },
    });
  });

  it("未処理の例外は 500 INTERNAL_ERROR を返し、内部情報を含めない", async () => {
    const { app, lines } = testApp();
    app.get("/boom", () => {
      throw new TypeError("SELECT * FROM secret_table failed");
    });
    const res = await app.request("/boom");
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("secret_table");
    expect(text).not.toContain("TypeError");
    expect(lines.some((l) => l.includes("secret_table"))).toBe(true);
  });

  it("AppError はそのコードとステータスで返す", async () => {
    const { app } = testApp();
    app.get("/conflict", () => {
      throw new AppError("CONFLICT");
    });
    const res = await app.request("/conflict");
    expect(res.status).toBe(409);
    expect(((await res.json()) as ErrorBody).error.code).toBe("CONFLICT");
  });

  it("4xx の HTTPException は対応する共通エラーコードにする", async () => {
    const { app } = testApp();
    app.get("/bad", () => {
      throw new HTTPException(400, { message: "Malformed JSON in request body" });
    });
    const res = await app.request("/bad");
    expect(res.status).toBe(400);
    const body = (await res.json()) as ErrorBody;
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.message).not.toContain("Malformed");
  });
});

describe("セキュリティヘッダー・CORS", () => {
  it("secureHeaders のヘッダーを付ける", async () => {
    const { app } = testApp();
    const res = await app.request("/health");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });

  it("許可リストにないオリジンには Access-Control-Allow-Origin を返さない", async () => {
    const { app } = testApp({ origins: ["https://allowed.example"] });
    const res = await app.request("/health", { headers: { Origin: "https://evil.example" } });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("許可リストにあるオリジンには Access-Control-Allow-Origin を返す", async () => {
    const { app } = testApp({ origins: ["https://allowed.example"] });
    const res = await app.request("/health", { headers: { Origin: "https://allowed.example" } });
    expect(res.headers.get("access-control-allow-origin")).toBe("https://allowed.example");
  });
});
