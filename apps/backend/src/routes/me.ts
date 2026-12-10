// GET /me（本人の情報）。設計書: docs/spec/api/me/get-me.md
// 本人のデータだけを返す。ユーザー ID は受け取らず、セッションのユーザーを対象にする（ASVS V8）。
import { Hono } from "hono";
import type { AppDependencies, AppEnv } from "../context.js";
import type { AuthenticatedSession } from "../auth/sessions.js";
import { requireSession } from "../middleware/auth.js";

/** GET /me・PATCH /me などで返す本人の情報。パスワードハッシュ・内部の id は含めない */
export function meResponse(auth: AuthenticatedSession, mfaRequired: boolean) {
  const { user } = auth;
  const hasAvatar = user.avatarContentType !== null;
  return {
    id: user.userId,
    name: user.name,
    email: user.email,
    role: user.role,
    isMfaEnabled: user.isMfaEnabled,
    mfaRequired,
    hasAvatar,
    avatarUpdatedAt: hasAvatar ? user.updatedAt.toISOString() : null,
    previousLoginAt: auth.previousLoginAt?.toISOString() ?? null,
    passwordChangedAt: user.passwordChangedAt?.toISOString() ?? null,
  };
}

export function meRoute(deps: AppDependencies) {
  const route = new Hono<AppEnv>();
  route.use(requireSession(deps));
  route.get("/", (c) => c.json(meResponse(c.get("auth"), deps.config.MFA_REQUIRED), 200));
  return route;
}
