// 認証（セッションの確認）と認可（ロールの確認）のミドルウェア（ASVS V4・V8）。
// web は `Authorization: Bearer <セッショントークン>` で渡す。
import type { MiddlewareHandler } from "hono";
import type { AppDependencies, AppEnv } from "../context.js";
import { AppError } from "../errors.js";
import { verifySession } from "../auth/sessions.js";

const BEARER = /^Bearer ([A-Za-z0-9_-]{1,128})$/;

export function requireSession(
  deps: Pick<AppDependencies, "prisma" | "config" | "now">,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const match = BEARER.exec(c.req.header("Authorization") ?? "");
    const token = match?.[1];
    if (!token) throw new AppError("UNAUTHENTICATED");
    const auth = await verifySession(
      deps.prisma,
      token,
      deps.now(),
      deps.config.SESSION_IDLE_TIMEOUT_MINUTES,
    );
    if (!auth) throw new AppError("UNAUTHENTICATED");
    c.set("auth", auth);
    await next();
  };
}

/** requireSession のあとに使う。ロールが足りなければ 403 */
export function requireRole(...roles: string[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!roles.includes(c.get("auth").user.role)) throw new AppError("PERMISSION_DENIED");
    await next();
  };
}
