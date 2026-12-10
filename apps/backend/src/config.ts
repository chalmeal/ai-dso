// 設定モジュール。環境変数を読むのはこのファイルだけにする（設計原則 1、ADR-013）。
// 必須の設定が足りない・不正な場合は、起動時にエラーにする（fail fast）。
import { z } from "zod";

const logLevels = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof logLevels)[number];

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  LOG_LEVEL: z.enum(logLevels).default("info"),
  // ブラウザから直接呼ぶことを許可するオリジン（カンマ区切り）。空なら許可しない
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    )
    .pipe(z.array(z.url({ protocol: /^https?$/ }))),
  // アプリ用の DB ユーザー（データの読み書きだけ）。ADR-017
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
});

export type Config = z.infer<typeof schema>;

export class ConfigError extends Error {
  constructor(readonly issues: readonly string[]) {
    super(`設定が不正です: ${issues.join(", ")}`);
    this.name = "ConfigError";
  }
}

/**
 * 環境変数から設定を読み込み、検証する。
 * エラーメッセージには項目名と理由だけを含め、値（接続文字列など）は含めない。
 */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    throw new ConfigError(
      result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    );
  }
  return result.data;
}
