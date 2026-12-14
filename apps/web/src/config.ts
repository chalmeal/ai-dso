// サーバー側の設定モジュール。環境変数を読むのはこのファイルだけにする（設計原則 1、ADR-013）。
// ブラウザに渡すバンドルに含まれないよう server-only にする。BACKEND_URL はブラウザに渡さない（ADR-010）。
import "server-only";
import { z } from "zod";

const logLevels = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof logLevels)[number];

const schema = z.object({
  BACKEND_URL: z.url({ protocol: /^https?$/ }),
  LOG_LEVEL: z.enum(logLevels).default("info"),
  // 画面のトップバー・タイトルに表示するアプリ名
  APP_NAME: z.string().trim().min(1).max(50).default("ai-dso テンプレート"),
  // web の前段にある、X-Forwarded-For に接続元を追加するリバースプロキシ（ロードバランサーなど）の数。
  // クライアントの IP アドレスは X-Forwarded-For の右からこの数番目を使う。0 は前段がない（開発環境）とき。
  // 0 のとき、利用者が自分で X-Forwarded-For を送ると IP アドレスを偽れるため、本番では実際の数を設定する
  TRUSTED_PROXY_COUNT: z.coerce.number().int().min(0).max(10).default(0),
});

export type Config = z.infer<typeof schema>;

export class ConfigError extends Error {
  constructor(readonly issues: readonly string[]) {
    super(`設定が不正です: ${issues.join(", ")}`);
    this.name = "ConfigError";
  }
}

/** 環境変数から設定を読み込み、検証する。メッセージには値を含めない */
export function parseConfig(env: Record<string, string | undefined>): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    throw new ConfigError(
      result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    );
  }
  return result.data;
}

let cached: Config | undefined;

/** 設定を返す。初回に検証する（サーバーの起動時に instrumentation.ts から呼ぶ） */
export function getConfig(): Config {
  cached ??= parseConfig(process.env);
  return cached;
}
