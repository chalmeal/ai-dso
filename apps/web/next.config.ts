import type { NextConfig } from "next";

// セキュリティヘッダー（ASVS V3、OWASP Top10 A02）。
// nonce を使う CSP（script-src の制限）は付けない（ADR-015）。ASVS L2 以上を目指す場合は見直す。
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  experimental: {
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
