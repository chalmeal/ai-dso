// クライアントの IP アドレスと User-Agent を取り出す。
// ブラウザは web だけを呼ぶため、backend から見た接続元は web になる。web が付けた X-Client-IP は、
// 設定 TRUST_CLIENT_IP_HEADER=true のときだけ信用する（backend を web 以外から呼べないようにするのは infra の役割）。
import { isIP } from "node:net";
import type { MiddlewareHandler } from "hono";
import { getConnInfo } from "@hono/node-server/conninfo";
import type { AppEnv } from "../context.js";

const USER_AGENT_MAX_LENGTH = 512;

function cleanUserAgent(value: string | undefined): string | null {
  if (!value) return null;
  const cleaned = value.replace(/\p{Cc}/gu, " ").trim();
  if (cleaned.length === 0) return null;
  return [...cleaned].slice(0, USER_AGENT_MAX_LENGTH).join("");
}

function cleanIp(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return isIP(trimmed) !== 0 ? trimmed : null;
}

export function clientInfo(trustClientIpHeader: boolean): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    let ipAddress: string | null = null;
    if (trustClientIpHeader) {
      ipAddress = cleanIp(c.req.header("X-Client-IP"));
    } else {
      try {
        ipAddress = cleanIp(getConnInfo(c).remote.address);
      } catch {
        // テスト（app.request）など、接続の情報がないときは取得できない
        ipAddress = null;
      }
    }
    const userAgent = cleanUserAgent(
      c.req.header("X-Client-User-Agent") ?? c.req.header("User-Agent"),
    );
    c.set("client", { ipAddress, userAgent });
    await next();
  };
}
