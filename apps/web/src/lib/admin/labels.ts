// 管理者設定の画面に表示する日本語名（ロール・状態・監査ログの操作・イベントログの種類と状態）。
// 設計書: docs/spec/db/tables/audit_logs.md、docs/spec/db/tables/event_logs.md

export const ROLE_LABELS = { admin: "管理者", normal: "一般" } as const;
export const USER_STATUS_LABELS = { invited: "招待中", active: "有効", disabled: "無効" } as const;
export const RESULT_LABELS = { success: "成功", failure: "失敗" } as const;

export const AUDIT_ACTION_LABELS = {
  login: "ログイン",
  mfa_verification: "確認コードの検証",
  logout: "ログアウト",
  password_reset_request: "パスワード再発行の申請",
  password_reset: "パスワード再設定",
  invitation_acceptance: "招待の受諾",
  profile_update: "ユーザー名の変更",
  avatar_update: "アイコンの設定",
  avatar_deletion: "アイコンの削除",
  password_change: "パスワードの変更",
  mfa_enable: "MFA の有効化",
  mfa_disable: "MFA の無効化",
  user_creation: "ユーザーの登録",
  user_update: "ユーザーの更新",
  invitation_resend: "招待の再送",
} as const;

export const EVENT_TYPE_LABELS = {
  batch: "バッチ",
  webhook: "Webhook",
  system: "システム",
} as const;
export const EVENT_STATUS_LABELS = {
  started: "実行中",
  succeeded: "成功",
  failed: "失敗",
} as const;

/** 知らない値はそのまま表示する（backend に種類が増えても画面が壊れないように） */
export function labelOf(labels: Record<string, string>, value: string): string {
  return Object.hasOwn(labels, value) ? (labels[value] ?? value) : value;
}

export const PER_PAGE_OPTIONS = [20, 50, 100] as const;

/** 監査ログの対象の表示（例: 「ユーザー #k3m9x2p7q4w8r1t5y6z0」）。対象がないときは「—」 */
export function targetText(log: { targetType: string | null; targetId: string | null }): string {
  if (!log.targetType || !log.targetId) return "—";
  return log.targetType === "user"
    ? `ユーザー #${log.targetId}`
    : `${log.targetType} #${log.targetId}`;
}
