import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config.js";

const valid = { DATABASE_URL: "postgresql://app:dummy@db:5432/appdb" };

describe("loadConfig", () => {
  it("必須項目があれば既定値で補って読み込む", () => {
    const config = loadConfig(valid);
    expect(config.PORT).toBe(8787);
    expect(config.LOG_LEVEL).toBe("info");
    expect(config.CORS_ALLOWED_ORIGINS).toEqual([]);
  });

  it("CORS_ALLOWED_ORIGINS をカンマ区切りで読み込む", () => {
    const config = loadConfig({
      ...valid,
      CORS_ALLOWED_ORIGINS: "https://a.example, https://b.example",
    });
    expect(config.CORS_ALLOWED_ORIGINS).toEqual(["https://a.example", "https://b.example"]);
  });

  it("DATABASE_URL がなければエラーにする", () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
  });

  it("不正な値はエラーにし、メッセージに値を含めない", () => {
    const secret = "mysql://user:p4ssw0rd@host/db";
    let caught: unknown;
    try {
      loadConfig({ DATABASE_URL: secret, PORT: "99999" });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ConfigError);
    const message = (caught as ConfigError).message;
    expect(message).toContain("DATABASE_URL");
    expect(message).toContain("PORT");
    expect(message).not.toContain("p4ssw0rd");
  });
});
