// セッションが無効（backend が 401 を返した）ときに移動する先。Cookie を消してログイン画面に移動する。
// Server Component では Cookie を消せないため、Route Handler にしている。
// 消すのは利用者自身の Cookie だけで、backend の状態は変えない（GET でよい）。
import { NextResponse, type NextRequest } from "next/server";
import { clearMfaCookies, clearSessionCookie } from "@/lib/session";

export async function GET(request: NextRequest) {
  await clearSessionCookie();
  await clearMfaCookies();
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "?reason=expired";
  return NextResponse.redirect(url);
}
