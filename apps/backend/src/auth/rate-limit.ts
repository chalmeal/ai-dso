// IP アドレスごとの回数制限（固定ウィンドウ）。
// プロセスのメモリで数えるため、複数台で動かすときは共有のストア（Redis など）を使う実装に替える
// （設計原則 2。インターフェースを分けているのはそのため）。
import { RATE_LIMIT_WINDOW_SECONDS, RATE_LIMITS, type RateLimitName } from "./constants.js";

export interface RateLimitResult {
  allowed: boolean;
  /** 制限を超えたとき、次に試せるまでの秒数 */
  retryAfterSeconds: number;
}

export interface RateLimiter {
  /** 1 回分を数え、制限を超えていないかを返す */
  hit(name: RateLimitName, key: string): RateLimitResult;
  /** 数えずに、すでに上限に達しているかを返す（失敗だけを数える制限で、試す前に確かめるときに使う） */
  check(name: RateLimitName, key: string): RateLimitResult;
}

interface Window {
  count: number;
  resetAt: number;
}

export class MemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, Window>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly windowMs = RATE_LIMIT_WINDOW_SECONDS * 1000,
    private readonly limits: Record<RateLimitName, number> = RATE_LIMITS,
  ) {}

  hit(name: RateLimitName, key: string): RateLimitResult {
    const now = this.now();
    this.sweep(now);
    const mapKey = `${name}:${key}`;
    let window = this.windows.get(mapKey);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + this.windowMs };
      this.windows.set(mapKey, window);
    }
    window.count += 1;
    if (window.count > this.limits[name]) {
      return { allowed: false, retryAfterSeconds: Math.ceil((window.resetAt - now) / 1000) };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  check(name: RateLimitName, key: string): RateLimitResult {
    const now = this.now();
    const window = this.windows.get(`${name}:${key}`);
    if (window && window.resetAt > now && window.count >= this.limits[name]) {
      return { allowed: false, retryAfterSeconds: Math.ceil((window.resetAt - now) / 1000) };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  // 期限の切れた枠を消して、メモリが増え続けないようにする
  private lastSweep = 0;
  private sweep(now: number) {
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(key);
    }
  }
}
