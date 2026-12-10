import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "out/**", "build/**", "coverage/**", "next-env.d.ts"]),
  {
    rules: {
      // XSS 対策: React の自動エスケープを迂回しない（IPA: XSS の根本的解決、ADR-015）
      "react/no-danger": "error",
      // 設定の分離: 環境変数は src/config.ts だけで読む（設計原則 1、ADR-013）
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message: "環境変数は src/config.ts の getConfig() から受け取ってください。",
        },
      ],
    },
  },
  {
    // instrumentation.ts は Next.js が設定する NEXT_RUNTIME（実行環境の判定）だけを読む
    // proxy.ts は CSP の開発時の緩和のために NODE_ENV（ビルド時に埋め込まれる）だけを読む
    files: ["src/config.ts", "src/instrumentation.ts", "src/proxy.ts", "test/**/*.ts"],
    rules: { "no-restricted-properties": "off" },
  },
]);
