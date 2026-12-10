// メールのリンクの URL フラグメント（#token=...）からトークンを読む（ADR-021）。

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

/** location.hash からトークンを取り出す。形式が違えば undefined */
export function readTokenFromHash(hash: string): string | undefined {
  const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const token = params.get("token");
  return token !== null && TOKEN_PATTERN.test(token) ? token : undefined;
}
