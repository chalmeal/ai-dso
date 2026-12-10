// Content-Security-Policy の組み立て（ADR-022）。proxy.ts から使う。
// script-src は nonce と 'strict-dynamic' で制限する（Next.js が自分のスクリプトに nonce を付ける）。
// style-src は 'unsafe-inline' を許す: React が描画する style 属性と、sonner・input-otp が実行時に
// 追加する <style> を nonce では許可できないため。スクリプトの実行は許さないので、XSS の被害を抑える効果は保つ。

/** リクエストごとの nonce（16 バイトの乱数、base64） */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function buildCsp(nonce: string, isDevelopment: boolean): string {
  const directives = [
    "default-src 'self'",
    // 開発時は React がエラーの表示に eval を使うため 'unsafe-eval' を足す（本番では足さない）
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  // 開発環境（http://localhost）では付けない
  if (!isDevelopment) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}
