import type { NextConfig } from "next";

// セキュリティヘッダー（ASVS V3、OWASP Top10 A02）。
// CSP はリクエストごとの nonce が必要なため、ここではなく src/proxy.ts で付ける（ADR-022）。
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // リリース情報の Markdown は実行時に読むため、standalone の出力に含める
  outputFileTracingIncludes: { "/**": ["./content/releases/**/*.md"] },
  experimental: {
    // Server Action のボディの上限（既定は 1MB）。アイコンの画像（1MB まで）と multipart の分を見込む
    serverActions: { bodySizeLimit: "2mb" },
    // next dev が AGENTS.md に書く「CLI のアップグレードの指示に従う」ブロックを無効にする。
    // ツールの出力を AI エージェントへの指示にしない（LLM Top10）。依存の更新は AGENTS.md と
    // pnpm-workspace.yaml の方針（バージョン固定、公開から7日未満は入れない）に従って行う。
    agentUpgrade: false,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
