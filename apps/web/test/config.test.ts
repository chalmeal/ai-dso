import { describe, expect, it } from "vitest";
import { ConfigError, parseConfig } from "@/config";

describe("parseConfig", () => {
  it("BACKEND_URL があれば読み込む", () => {
    const config = parseConfig({ BACKEND_URL: "http://localhost:8787" });
    expect(config.BACKEND_URL).toBe("http://localhost:8787");
    expect(config.LOG_LEVEL).toBe("info");
    expect(config.APP_NAME).toBe("ai-dso テンプレート");
    expect(config.TRUSTED_PROXY_COUNT).toBe(0);
  });

  it("TRUSTED_PROXY_COUNT は 0〜10 の整数だけを受け付ける", () => {
    const base = { BACKEND_URL: "http://localhost:8787" };
    expect(parseConfig({ ...base, TRUSTED_PROXY_COUNT: "1" }).TRUSTED_PROXY_COUNT).toBe(1);
    expect(() => parseConfig({ ...base, TRUSTED_PROXY_COUNT: "-1" })).toThrow(ConfigError);
    expect(() => parseConfig({ ...base, TRUSTED_PROXY_COUNT: "abc" })).toThrow(ConfigError);
  });

  it("BACKEND_URL がなければエラーにする", () => {
    expect(() => parseConfig({})).toThrow(ConfigError);
  });

  it("http・https 以外の URL はエラーにし、メッセージに値を含めない", () => {
    expect(() => parseConfig({ BACKEND_URL: "file:///etc/passwd" })).toThrow(ConfigError);
    try {
      parseConfig({ BACKEND_URL: "file:///etc/passwd" });
    } catch (error) {
      expect((error as Error).message).not.toContain("/etc/passwd");
    }
  });
});
