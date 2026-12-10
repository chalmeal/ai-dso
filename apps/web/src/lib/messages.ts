// 画面のメッセージ（docs/spec/screen/ の各画面の「メッセージ」）。backend のエラーコードから表示する文を決める。
// backend が返す message はそのまま表示しない（表示する文は画面の設計書で決める）。

/** ログイン画面のクエリ reason ごとのメッセージ。ここにない値は無視する */
export const loginReasonMessages = {
  logged_out: { type: "success", text: "ログアウトしました。" },
  expired: {
    type: "error",
    text: "一定時間操作がなかったため、ログアウトしました。もう一度ログインしてください。",
  },
  mfa_invalid: {
    type: "error",
    text: "確認の有効期限が切れたか、入力の誤りが多すぎます。もう一度ログインしてください。",
  },
  password_reset: {
    type: "success",
    text: "パスワードを再設定しました。新しいパスワードでログインしてください。",
  },
  password_set: {
    type: "success",
    text: "パスワードを設定しました。メールアドレスと設定したパスワードでログインしてください。",
  },
} as const;

export type LoginReason = keyof typeof loginReasonMessages;

export function parseLoginReason(value: string | string[] | undefined): LoginReason | undefined {
  if (typeof value !== "string") return undefined;
  return Object.hasOwn(loginReasonMessages, value) ? (value as LoginReason) : undefined;
}

export const PASSWORD_GUIDE =
  "12 文字以上で入力してください。15 文字以上をおすすめします。よく使われるパスワードや、メールアドレス・ユーザー名を含むものは使えません。";

/** パスワードの方針に合わないとき（VALIDATION_ERROR の details の reason）のメッセージ */
export function passwordViolationMessage(reason: unknown): string | undefined {
  switch (reason) {
    case "too_short":
    case "too_long":
      return "パスワードは 12〜128 文字で入力してください。";
    case "common_password":
      return "よく使われているパスワードのため使えません。別のパスワードを入力してください。";
    case "contains_user_info":
      return "メールアドレスやユーザー名を含むパスワードは使えません。別のパスワードを入力してください。";
    default:
      return undefined;
  }
}

/** VALIDATION_ERROR の details から、メールアドレスの欄のメッセージを探す（初回パスワード設定） */
export function emailErrorFromDetails(details: unknown[]): string | undefined {
  for (const detail of details) {
    if (typeof detail === "object" && detail !== null && "field" in detail && "reason" in detail) {
      if (detail.field === "email") {
        return detail.reason === "email_mismatch"
          ? "招待されたメールアドレスを入力してください。"
          : "メールアドレスを正しい形式で入力してください。";
      }
    }
  }
  return undefined;
}

/** VALIDATION_ERROR の details から、パスワードの欄のメッセージを探す */
export function passwordErrorFromDetails(details: unknown[], field: string): string | undefined {
  for (const detail of details) {
    if (typeof detail === "object" && detail !== null && "field" in detail && "reason" in detail) {
      if (detail.field === field) {
        const message = passwordViolationMessage(detail.reason);
        if (message) return message;
      }
    }
  }
  return undefined;
}
