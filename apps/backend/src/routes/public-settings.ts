// GET /public-settings（画面に必要な、公開してよい設定）。設計書: docs/spec/api/settings/get-public-settings.md
// 項目を足すときは、公開してよい値か（秘密の値・内部の構成を明かさないか）を確かめる。
import { Hono } from "hono";
import type { AppDependencies, AppEnv } from "../context.js";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../auth/constants.js";

export function publicSettingsRoute(deps: Pick<AppDependencies, "config">) {
  const route = new Hono<AppEnv>();
  route.get("/", (c) =>
    c.json(
      {
        mfaRequired: deps.config.MFA_REQUIRED,
        passwordMinLength: PASSWORD_MIN_LENGTH,
        passwordMaxLength: PASSWORD_MAX_LENGTH,
      },
      200,
    ),
  );
  return route;
}
