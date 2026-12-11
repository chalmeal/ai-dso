// 認証の業務ルールの値（docs/spec/feature/authentication.md）。
// 設定で変えられる値（セッションの期限・MFA を必須にするか）は src/config.ts にある。

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/** ログインの連続失敗でロックする回数と時間 */
export const LOGIN_LOCK_THRESHOLD = 10;
export const LOGIN_LOCK_MINUTES = 15;

/** MFA の確認コード */
export const MFA_CHALLENGE_TTL_MINUTES = 10;
export const MFA_CODE_TTL_MINUTES = 10;
export const MFA_MAX_FAILED_ATTEMPTS = 5;
export const MFA_RESEND_INTERVAL_SECONDS = 60;
export const MFA_MAX_RESENDS = 3;

/** 招待・パスワード再発行のトークン */
export const INVITATION_TTL_HOURS = 72;
export const PASSWORD_RESET_TTL_MINUTES = 30;
/** 同じメールアドレスへの再発行のメールの上限（1 時間あたり） */
export const PASSWORD_RESET_MAX_PER_HOUR = 3;

/** セッションの last_accessed_at を更新する間隔（書き込みを減らすため） */
export const SESSION_TOUCH_INTERVAL_SECONDS = 60;

/** IP アドレスごとの回数制限（15 分あたり） */
export const RATE_LIMIT_WINDOW_SECONDS = 15 * 60;
export const RATE_LIMITS = {
  login: 50,
  mfaVerification: 50,
  mfaCode: 20,
  passwordResetRequest: 10,
  tokenUse: 20,
  /** 現在のパスワードの誤り（ユーザーごと。パスワードの変更と MFA の無効化で合わせて数える）。誤ったときだけ数える */
  currentPassword: 5,
} as const;

export type RateLimitName = keyof typeof RATE_LIMITS;

export const minutes = (n: number) => n * 60 * 1000;
export const hours = (n: number) => n * 60 * 60 * 1000;
export const days = (n: number) => n * 24 * 60 * 60 * 1000;
