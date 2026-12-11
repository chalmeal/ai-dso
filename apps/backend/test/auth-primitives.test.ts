// 認証の部品（乱数・ハッシュ・パスワードの方針・回数制限・確認コード）の単体テスト。
import { describe, expect, it } from "vitest";
import { codeExpiry, isCodeValid, maskEmail } from "../src/auth/mfa.js";
import {
  generateCode,
  generateToken,
  generateUserId,
  hashToken,
  hmacCode,
  safeEqualHex,
  USER_ID_PATTERN,
} from "../src/auth/crypto.js";
import { minutes } from "../src/auth/constants.js";
import {
  checkPasswordPolicy,
  hashPassword,
  verifyDummyPassword,
  verifyPassword,
} from "../src/auth/password.js";
import { MemoryRateLimiter } from "../src/auth/rate-limit.js";

const secret = "test-secret-test-secret-test-secret-0123";

describe("crypto", () => {
  it("トークンは 32 バイトの base64url で、毎回違う", () => {
    const a = generateToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateToken()).not.toBe(a);
  });

  it("トークンのハッシュは SHA-256 の 16 進数で、元のトークンを含まない", () => {
    const token = generateToken();
    const digest = hashToken(token);
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(digest);
    expect(digest).not.toContain(token);
  });

  it("確認コードは 6 桁の数字", () => {
    for (let i = 0; i < 100; i += 1) expect(generateCode()).toMatch(/^\d{6}$/);
  });

  it("確認コードの HMAC は鍵で変わる", () => {
    expect(hmacCode(secret, "123456")).not.toBe(hmacCode(`${secret}x`, "123456"));
  });

  it("safeEqualHex は同じ値だけ true を返し、長さが違う・空なら false", () => {
    const a = hashToken("a");
    expect(safeEqualHex(a, a)).toBe(true);
    expect(safeEqualHex(a, hashToken("b"))).toBe(false);
    expect(safeEqualHex(a, a.slice(0, 10))).toBe(false);
    expect(safeEqualHex("", "")).toBe(false);
  });

  it("ユーザー ID は英小文字と数字の 20 文字", () => {
    const ids = new Set(Array.from({ length: 100 }, generateUserId));
    for (const id of ids) expect(id).toMatch(USER_ID_PATTERN);
    expect(ids.size).toBe(100);
  });
});

describe("パスワード", () => {
  const context = { email: "taro.yamada@example.com", name: "Yamada Taro" };

  it("ハッシュは Argon2id で、正しいパスワードだけ検証に通る", async () => {
    const passwordHash = await hashPassword("correct horse battery");
    expect(passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(passwordHash, "correct horse battery")).toBe(true);
    expect(await verifyPassword(passwordHash, "wrong horse battery")).toBe(false);
  });

  it("壊れたハッシュは例外にせず false を返す", async () => {
    expect(await verifyPassword("not-a-hash", "anything")).toBe(false);
  });

  it("ダミーの検証は常に false", async () => {
    expect(await verifyDummyPassword("dummy-password-for-timing-equalization")).toBe(false);
  });

  it("12 文字以上 128 文字以下で、一覧にも利用者の情報にも当たらなければ合う", () => {
    expect(checkPasswordPolicy("test-password-0001-aaaa", context)).toEqual([]);
  });

  it("11 文字は too_short、129 文字は too_long", () => {
    expect(checkPasswordPolicy("a".repeat(11), context)).toEqual(["too_short"]);
    expect(checkPasswordPolicy("a".repeat(12), context)).not.toContain("too_short");
    expect(checkPasswordPolicy("a".repeat(128), context)).not.toContain("too_long");
    expect(checkPasswordPolicy("a".repeat(129), context)).toEqual(["too_long"]);
  });

  it("文字数はコードポイントで数える（絵文字 12 個は 12 文字）", () => {
    expect(checkPasswordPolicy("🔑".repeat(12), context)).not.toContain("too_short");
  });

  it("よく使われるパスワードは大文字小文字を問わず common_password", () => {
    expect(checkPasswordPolicy("Password1234", context)).toContain("common_password");
  });

  it("メールアドレスのローカル部や名前（空白を除く）を含むと contains_user_info", () => {
    expect(checkPasswordPolicy("my-TARO.YAMADA-pass", context)).toContain("contains_user_info");
    expect(checkPasswordPolicy("xx-yamadataro-xx", context)).toContain("contains_user_info");
  });

  it("4 文字未満のローカル部は照合しない", () => {
    expect(
      checkPasswordPolicy("abc-river-lantern", { email: "abc@example.com", name: "Al" }),
    ).toEqual([]);
  });
});

describe("MemoryRateLimiter", () => {
  it("上限までは許可し、超えたら次に試せるまでの秒数を返す", () => {
    let now = 0;
    const limiter = new MemoryRateLimiter(() => now, 60_000, {
      login: 2,
      mfaVerification: 2,
      mfaCode: 2,
      passwordResetRequest: 2,
      tokenUse: 2,
      currentPassword: 2,
    });
    expect(limiter.hit("login", "1.1.1.1").allowed).toBe(true);
    expect(limiter.hit("login", "1.1.1.1").allowed).toBe(true);
    now = 30_000;
    expect(limiter.hit("login", "1.1.1.1")).toEqual({ allowed: false, retryAfterSeconds: 30 });
    // 別の IP・別の種類は別に数える
    expect(limiter.hit("login", "2.2.2.2").allowed).toBe(true);
    expect(limiter.hit("tokenUse", "1.1.1.1").allowed).toBe(true);
    // ウィンドウが過ぎたら戻る
    now = 60_000;
    expect(limiter.hit("login", "1.1.1.1").allowed).toBe(true);
  });
});

describe("MFA の補助関数", () => {
  const now = new Date("2026-12-10T00:00:00Z");

  it("確認コードの期限は 10 分後で、チャレンジの期限を超えない", () => {
    const far = new Date(now.getTime() + minutes(60));
    const near = new Date(now.getTime() + minutes(3));
    expect(codeExpiry(now, far).getTime()).toBe(now.getTime() + minutes(10));
    expect(codeExpiry(now, near)).toEqual(near);
  });

  it("isCodeValid: 正しいコードで期限内なら valid、違えば code_invalid、期限切れなら code_expired", () => {
    const challenge = {
      codeHmac: hmacCode(secret, "123456"),
      codeExpiresAt: new Date(now.getTime() + minutes(10)),
    };
    expect(isCodeValid(challenge, "123456", secret, now)).toEqual({ valid: true });
    expect(isCodeValid(challenge, "654321", secret, now)).toEqual({
      valid: false,
      reason: "code_invalid",
    });
    expect(isCodeValid(challenge, "123456", secret, challenge.codeExpiresAt)).toEqual({
      valid: false,
      reason: "code_expired",
    });
  });

  it("maskEmail はローカル部の先頭 1 文字だけを残す", () => {
    expect(maskEmail("taro@example.com")).toBe("t***@example.com");
  });
});
