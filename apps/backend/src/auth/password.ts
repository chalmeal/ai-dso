// パスワードのハッシュ（Argon2id）と方針の確認（docs/spec/feature/authentication.md#パスワード、ASVS 6.2）。
import { readFileSync } from "node:fs";
import { hash, verify } from "@node-rs/argon2";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./constants.js";

// OWASP Password Storage Cheat Sheet の推奨値（m=19 MiB, t=2, p=1）。アルゴリズムの既定は Argon2id
const ARGON2_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    // ハッシュの形式が壊れているときは失敗として扱う
    return false;
  }
}

// アカウントがないときも同じ時間をかけて検証するためのダミーのハッシュ（起動時に 1 回だけ作る）
let dummyHash: Promise<string> | undefined;

/** アカウントがないときに呼ぶ。処理時間の差を小さくする（結果は常に false） */
export async function verifyDummyPassword(password: string): Promise<false> {
  dummyHash ??= hashPassword("dummy-password-for-timing-equalization");
  await verifyPassword(await dummyHash, password);
  return false;
}

export type PasswordViolation =
  "too_short" | "too_long" | "common_password" | "contains_user_info" | "same_as_current";

let commonPasswords: Set<string> | undefined;

/** よく使われるパスワードの一覧（data/common-passwords.txt、英小文字）。src/auth・dist/auth のどちらからも同じ場所を指す */
function loadCommonPasswords(): Set<string> {
  commonPasswords ??= new Set(
    readFileSync(new URL("../../data/common-passwords.txt", import.meta.url), "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0),
  );
  return commonPasswords;
}

export interface PasswordContext {
  email: string;
  name: string;
}

/** 文字数（Unicode のコードポイント単位で数える） */
export function passwordLength(password: string): number {
  return [...password].length;
}

/** パスワードの方針に合うかを確かめ、合わない理由を返す（空なら合う） */
export function checkPasswordPolicy(
  password: string,
  context: PasswordContext,
): PasswordViolation[] {
  const length = passwordLength(password);
  if (length < PASSWORD_MIN_LENGTH) return ["too_short"];
  if (length > PASSWORD_MAX_LENGTH) return ["too_long"];

  const violations: PasswordViolation[] = [];
  const lower = password.toLowerCase();
  if (loadCommonPasswords().has(lower)) violations.push("common_password");
  if (containsUserInfo(lower, context)) violations.push("contains_user_info");
  return violations;
}

function containsUserInfo(lowerPassword: string, { email, name }: PasswordContext): boolean {
  const candidates = new Set<string>();
  const normalizedEmail = email.toLowerCase();
  candidates.add(normalizedEmail);
  const localPart = normalizedEmail.split("@")[0] ?? "";
  if (localPart.length >= 4) candidates.add(localPart);
  const compactName = name.toLowerCase().replace(/\s+/g, "");
  if (compactName.length >= 4) candidates.add(compactName);
  return [...candidates].some((value) => value.length > 0 && lowerPassword.includes(value));
}
