import { describe, expect, it } from "vitest";
import { ConfigError, parseConfig } from "@/config";

describe("parseConfig", () => {
  it("BACKEND_URL があれば読み込む", () => {
    const config = parseConfig({ BACKEND_URL: "http://localhost:8787" });
    expect(config.BACKEND_URL).toBe("http://localhost:8787");
    expect(config.LOG_LEVEL).toBe("info");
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
