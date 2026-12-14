// 画面のパスの分類。proxy.ts（server-only を読み込めない）からも使う。

/** ログインしなくても開ける画面のパス（そのパスと配下） */
const PUBLIC_PREFIXES = ["/login", "/password", "/session"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
