import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { isPublicPath } from "@/lib/paths";
import { proxy } from "@/proxy";

function request(path: string, cookie?: string) {
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    headers: cookie ? { cookie } : {},
  });
}

describe("proxy", () => {
  it("セッションの Cookie がなければ、ログインが必要な画面からログイン画面に移動する", () => {
    const res = proxy(request("/dashboard?x=1"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("ログイン前の画面は Cookie がなくても開け、CSP と nonce を付ける", () => {
    const res = proxy(request("/login"));
    expect(res.headers.get("location")).toBeNull();
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    // Next.js が nonce を読めるよう、リクエストのヘッダーにも渡す
    expect(res.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
  });

  it("リクエストごとに nonce を変える", () => {
    const a = proxy(request("/login")).headers.get("content-security-policy");
    const b = proxy(request("/login")).headers.get("content-security-policy");
    expect(a).not.toBe(b);
  });

  it("セッションの Cookie があれば移動しない", () => {
    const res = proxy(request("/dashboard", "__Host-session=token"));
    expect(res.headers.get("location")).toBeNull();
  });
});

describe("isPublicPath", () => {
  it("ログイン前の画面とその配下だけを公開にする", () => {
    for (const path of [
      "/login",
      "/login/mfa",
      "/password/forgot",
      "/password/reset",
      "/session/expired",
    ]) {
      expect(isPublicPath(path)).toBe(true);
    }
    for (const path of ["/", "/dashboard", "/loginx", "/passwords", "/settings/profile"]) {
      expect(isPublicPath(path)).toBe(false);
    }
  });
});
