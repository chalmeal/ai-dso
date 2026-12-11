// メールの文面。件名は固定の文字列にし、利用者の入力（ユーザー名など）は本文にだけ入れる（IPA 1.8）。
// アプリの名前はプロジェクトごとに変える。
import type { MailMessage } from "./mailer.js";

export const MAIL_APP_NAME = "ai-dso テンプレート";

const footer = `\n\n--\n${MAIL_APP_NAME}\nこのメールに心当たりがない場合は、何もせずに破棄してください。`;

/** 改行などの制御文字を本文に入れないようにする（ユーザー名などの表示用） */
function sanitizeLine(value: string): string {
  return value.replace(/\p{Cc}/gu, " ");
}

export function mfaCodeMail(to: string, code: string, ttlMinutes: number): MailMessage {
  return {
    to,
    subject: `【${MAIL_APP_NAME}】確認コード`,
    text: `確認コードは次のとおりです。\n\n${code}\n\nこのコードの有効期限は ${ttlMinutes} 分です。誰にも教えないでください。${footer}`,
  };
}

export function passwordResetMail(to: string, url: string, ttlMinutes: number): MailMessage {
  return {
    to,
    subject: `【${MAIL_APP_NAME}】パスワードの再設定`,
    text: `パスワードの再設定を受け付けました。次のリンクから新しいパスワードを設定してください。\n\n${url}\n\nこのリンクの有効期限は ${ttlMinutes} 分で、1 回だけ使えます。${footer}`,
  };
}

export function invitationMail(
  to: string,
  name: string,
  url: string,
  ttlHours: number,
): MailMessage {
  return {
    to,
    subject: `【${MAIL_APP_NAME}】アカウントへの招待`,
    text: `${sanitizeLine(name)} さん\n\n${MAIL_APP_NAME} に招待されました。次のリンクからパスワードを設定すると、ログインできるようになります。\n\n${url}\n\nこのリンクの有効期限は ${ttlHours} 時間で、1 回だけ使えます。期限が切れたときは、管理者に招待の再送を依頼してください。${footer}`,
  };
}

/**
 * メールアドレスが管理者に変えられたことを、変更前のメールアドレスに知らせる（乗っ取りに気付けるようにする）。
 * 新しいメールアドレスは本文に書かない。
 */
export function emailChangedMail(to: string, name: string): MailMessage {
  return {
    to,
    subject: `【${MAIL_APP_NAME}】メールアドレスの変更`,
    text: `${sanitizeLine(name)} さん\n\n${MAIL_APP_NAME} のアカウントのメールアドレスが、管理者によって変更されました。このメールアドレスでは、今後ログインできません。\n\n心当たりがない場合は、管理者に連絡してください。${footer}`,
  };
}
