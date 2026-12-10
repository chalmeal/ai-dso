// ルートで共通に使う確認処理。
import type { Context } from "hono";
import type { AppDependencies, AppEnv } from "../context.js";
import type { RateLimitName } from "../auth/constants.js";
import { rateLimited } from "../errors.js";

/** IP アドレスごとの回数制限を確かめる。超えていたら 429 RATE_LIMITED（Retry-After 付き） */
export function enforceRateLimit(
  deps: Pick<AppDependencies, "rateLimiter">,
  c: Context<AppEnv>,
  name: RateLimitName,
): void {
  const key = c.get("client").ipAddress ?? "unknown";
  const result = deps.rateLimiter.hit(name, key);
  if (!result.allowed) throw rateLimited(result.retryAfterSeconds);
}
