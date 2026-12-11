// イベントログの処理時間の表示。

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

/** 実行中のまま、この時間を超えたら注意の表示にする */
export const LONG_RUNNING_MS = HOUR;

/** 時間（ミリ秒）を「N 時間 N 分」「N 分 N 秒」「N 秒」で表す */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < SECOND) return "1 秒未満";
  if (ms < MINUTE) return `${Math.floor(ms / SECOND)} 秒`;
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)} 分 ${Math.floor((ms % MINUTE) / SECOND)} 秒`;
  return `${Math.floor(ms / HOUR)} 時間 ${Math.floor((ms % HOUR) / MINUTE)} 分`;
}

/** 処理時間（終わっていなければ now までの経過時間）と、長く実行中かどうか */
export function eventDuration(
  log: { status: string; startedAt: string; finishedAt: string | null },
  now: Date,
): { text: string; running: boolean; longRunning: boolean } {
  const start = new Date(log.startedAt).getTime();
  const end = log.finishedAt ? new Date(log.finishedAt).getTime() : now.getTime();
  const ms = end - start;
  const running = log.finishedAt === null;
  return { text: formatDuration(ms), running, longRunning: running && ms > LONG_RUNNING_MS };
}
