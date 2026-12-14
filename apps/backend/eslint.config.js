import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", "coverage/", "src/generated/"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      "no-restricted-properties": [
        "error",
        // SQL インジェクション対策: パラメータ化されない生の SQL を禁止する（OWASP Top10 A05、ADR-016）
        {
          property: "$queryRawUnsafe",
          message: "パラメータ化される $queryRaw（タグ付きテンプレート）を使ってください。",
        },
        {
          property: "$executeRawUnsafe",
          message: "パラメータ化される $executeRaw（タグ付きテンプレート）を使ってください。",
        },
        // 設定の分離: 環境変数は src/config.ts だけで読む（設計原則 1、ADR-013）
        {
          object: "process",
          property: "env",
          message: "環境変数は src/config.ts の loadConfig() から受け取ってください。",
        },
      ],
    },
  },
  {
    files: ["src/config.ts", "test/**/*.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { property: "$queryRawUnsafe" },
        { property: "$executeRawUnsafe" },
      ],
    },
  },
);
