// Next.js の proxy（旧 middleware）。すべてのページのリクエストの前に動く。
// 1. リクエストごとに nonce を作り、CSP を付ける（ADR-022）
// 2. セッションの Cookie がないまま、ログインが必要な画面を開いたら、ログイン画面に移動する
// Cookie があるかだけを見る補助で、セッションが有効かは backend が API ごとに確かめる。
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/cookie-names";
import { buildCsp, generateNonce } from "@/lib/csp";
import { isPublicPath } from "@/lib/paths";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isPublicPath(pathname) && !request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const nonce = generateNonce();
  // NODE_ENV はビルド時に埋め込まれる（設定ではないため config.ts を通さない）
  const csp = buildCsp(nonce, process.env.NODE_ENV === "development");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // 静的なファイル・画像の最適化・favicon は除く
      source: "/((?!_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
