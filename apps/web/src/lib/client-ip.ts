// クライアントの IP アドレスを X-Forwarded-For から決める。
// Next.js は X-Forwarded-For がないときだけ接続元のアドレスを入れ、あるときはそのまま渡す。
// そのため、利用者が送った値（左側）は信用せず、前段のプロキシが追加した右側の値を使う。
import { isIP } from "node:net";

/**
 * X-Forwarded-For の右から数えて、信用できる位置のアドレスを返す。
 * trustedProxyCount が 0（前段がない）のときは右端を使う。形式が IP アドレスでなければ null。
 */
export function clientIpFromForwardedFor(
  header: string | null | undefined,
  trustedProxyCount: number,
): string | null {
  if (!header) return null;
  const entries = header
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  const index = entries.length - Math.max(trustedProxyCount, 1);
  const candidate = index >= 0 ? entries[index] : undefined;
  if (!candidate) return null;
  return isIP(candidate) !== 0 ? candidate : null;
}
