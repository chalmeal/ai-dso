// トークン・確認コード・ユーザー ID の生成とハッシュ。乱数は暗号論的に安全なもの（node:crypto）だけを使う（ASVS V11）。
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/** セッション・仮トークン・招待と再発行のトークン（32 バイトの乱数、base64url） */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** トークンの SHA-256（16 進数）。トークンは推測できない乱数なので、ソルトや遅いハッシュは使わない */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** 6 桁の確認コード */
export function generateCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

/** 確認コードの HMAC-SHA256（16 進数）。6 桁は総当たりしやすいため、鍵のないハッシュにしない */
export function hmacCode(secret: string, code: string): string {
  return createHmac("sha256", secret).update(code, "utf8").digest("hex");
}

/** 16 進数の文字列を一定時間で比べる */
export function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

const USER_ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
export const USER_ID_LENGTH = 20;
export const USER_ID_PATTERN = /^[a-z0-9]{20}$/;

/** 外に見せるユーザー ID（英小文字と数字の 20 文字。users.user_id） */
export function generateUserId(): string {
  let id = "";
  for (let i = 0; i < USER_ID_LENGTH; i += 1) {
    id += USER_ID_ALPHABET[randomInt(0, USER_ID_ALPHABET.length)];
  }
  return id;
}
