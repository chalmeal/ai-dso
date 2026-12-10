// Cookie の名前（ADR-018）。proxy.ts（server-only を読み込めない）からも使うため、別のファイルに置く。
// __Host- を付け、Secure・Path=/・Domain なしでしか設定できないようにする。

/** セッショントークン */
export const SESSION_COOKIE = "__Host-session";
/** MFA の仮トークン（パスワードの認証が済んでから確認コードを入力するまで） */
export const MFA_COOKIE = "__Host-mfa";
/** 確認コードの送り先（一部を伏せたメールアドレス）。画面に表示するためだけに使う */
export const MFA_DESTINATION_COOKIE = "__Host-mfa-destination";
