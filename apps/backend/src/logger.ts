// 構造化ログ（JSON）を標準出力・標準エラー出力に出すロガー（設計原則 3）。
// ファイルへの書き込みやローテーションはしない。収集・保管は実行環境に任せる。
// 認証情報・個人情報をログに渡さないこと（ASVS V16、OWASP Top10 A09）。
import type { LogLevel } from "./config.js";

const order: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export type LogFields = Record<string, unknown>;

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
}

export interface LogSink {
  stdout(line: string): void;
  stderr(line: string): void;
}

const processSink: LogSink = {
  stdout: (line) => process.stdout.write(`${line}\n`),
  stderr: (line) => process.stderr.write(`${line}\n`),
};

export function createLogger(level: LogLevel, sink: LogSink = processSink): Logger {
  const write = (lvl: LogLevel, message: string, fields: LogFields = {}) => {
    if (order[lvl] < order[level]) return;
    const line = JSON.stringify({ time: new Date().toISOString(), level: lvl, message, ...fields });
    if (lvl === "warn" || lvl === "error") sink.stderr(line);
    else sink.stdout(line);
  };
  return {
    debug: (message, fields) => write("debug", message, fields),
    info: (message, fields) => write("info", message, fields),
    warn: (message, fields) => write("warn", message, fields),
    error: (message, fields) => write("error", message, fields),
  };
}

/** 例外をログに出せる形にする。スタックトレースはログにだけ出し、レスポンスには含めない */
export function serializeError(error: unknown): LogFields {
  if (error instanceof Error) {
    return { name: error.name, message: error.message, stack: error.stack };
  }
  return { value: String(error) };
}
