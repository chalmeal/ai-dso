import { describe, expect, it } from "vitest";
import { clientIpFromForwardedFor } from "@/lib/client-ip";

describe("clientIpFromForwardedFor", () => {
  it("前段がない（0）ときは右端を使う", () => {
    expect(clientIpFromForwardedFor("203.0.113.5", 0)).toBe("203.0.113.5");
  });

  it("前段のプロキシが 1 つなら右端、2 つなら右から 2 番目を使い、利用者が送った左側は使わない", () => {
    const header = "198.51.100.1, 203.0.113.5, 10.0.0.2";
    expect(clientIpFromForwardedFor(header, 1)).toBe("10.0.0.2");
    expect(clientIpFromForwardedFor(header, 2)).toBe("203.0.113.5");
  });

  it("数が足りない・IP アドレスでない・空なら null", () => {
    expect(clientIpFromForwardedFor("203.0.113.5", 2)).toBeNull();
    expect(clientIpFromForwardedFor("not-an-ip", 0)).toBeNull();
    expect(clientIpFromForwardedFor("", 0)).toBeNull();
    expect(clientIpFromForwardedFor(null, 0)).toBeNull();
  });

  it("IPv6 を受け付ける", () => {
    expect(clientIpFromForwardedFor("::1", 0)).toBe("::1");
  });
});
