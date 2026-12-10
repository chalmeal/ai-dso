// サーバー側の構造化ログ（JSON）を標準出力・標準エラー出力に出す（設計原則 3）。
// 認証情報・個人情報をログに渡さないこと。
import "server-only";
import { getConfig, type LogLevel } from "@/config";

const order: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function write(level: LogLevel, message: string, fields: Record<string, unknown> = {}) {
  if (order[level] < order[getConfig().LOG_LEVEL]) return;
  const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...fields });
  if (level === "warn" || level === "error") console.error(line);
  else console.log(line);
}

export const logger = {
  debug: (message: string, fields?: Record<string, unknown>) => write("debug", message, fields),
  info: (message: string, fields?: Record<string, unknown>) => write("info", message, fields),
  warn: (message: string, fields?: Record<string, unknown>) => write("warn", message, fields),
  error: (message: string, fields?: Record<string, unknown>) => write("error", message, fields),
};
