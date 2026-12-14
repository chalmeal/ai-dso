import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config.js";

// 値はすべてダミー
const valid = {
  DATABASE_URL: "postgresql://app:dummy@db:5432/appdb",
  APP_BASE_URL: "https://app.example/",
  AUTH_SECRET: "dummy-secret-dummy-secret-dummy-secret",
  SMTP_HOST: "mailpit",
  MAIL_FROM: "noreply@app.example",
};

describe("loadConfig", () => {
  it("必須項目があれば既定値で補って読み込む", () => {
    const config = loadConfig(valid);
    expect(config.PORT).toBe(8787);
    expect(config.LOG_LEVEL).toBe("info");
    expect(config.CORS_ALLOWED_ORIGINS).toEqual([]);
    expect(config.MFA_REQUIRED).toBe(true);
    expect(config.SESSION_IDLE_TIMEOUT_MINUTES).toBe(30);
    expect(config.SESSION_ABSOLUTE_TIMEOUT_HOURS).toBe(12);
    expect(config.TRUST_CLIENT_IP_HEADER).toBe(false);
    expect(config.SMTP_PORT).toBe(587);
    expect(config.SMTP_USER).toBeUndefined();
  });

  it("APP_BASE_URL の末尾のスラッシュを取り除く", () => {
    expect(loadConfig(valid).APP_BASE_URL).toBe("https://app.example");
  });

  it("MFA_REQUIRED は true / false だけを受け付ける", () => {
    expect(loadConfig({ ...valid, MFA_REQUIRED: "false" }).MFA_REQUIRED).toBe(false);
    expect(() => loadConfig({ ...valid, MFA_REQUIRED: "no" })).toThrow(ConfigError);
  });

  it("AUTH_SECRET が 32 文字未満ならエラーにし、メッセージに値を含めない", () => {
    let caught: unknown;
    try {
      loadConfig({ ...valid, AUTH_SECRET: "short-secret-value" });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ConfigError);
    expect((caught as ConfigError).message).toContain("AUTH_SECRET");
    expect((caught as ConfigError).message).not.toContain("short-secret-value");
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
      loadConfig({ ...valid, DATABASE_URL: secret, PORT: "99999" });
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
