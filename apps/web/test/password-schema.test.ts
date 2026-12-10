import { describe, expect, it } from "vitest";
import { newPasswordFormSchema } from "@/lib/password-schema";

const password = "test-password-0001-aaaa";

function fieldsWithIssues(requireEmail: boolean, value: Record<string, string>) {
  const result = newPasswordFormSchema(requireEmail).safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
}

describe("newPasswordFormSchema", () => {
  it("初回パスワード設定ではメールアドレスを必須にし、形式を確かめる", () => {
    expect(fieldsWithIssues(true, { email: "", password, confirmation: password })).toEqual([
      "email",
    ]);
    expect(fieldsWithIssues(true, { email: "abc", password, confirmation: password })).toEqual([
      "email",
    ]);
    expect(
      fieldsWithIssues(true, { email: " new@example.com ", password, confirmation: password }),
    ).toEqual([]);
  });

  it("パスワード再設定ではメールアドレスを確かめない", () => {
    expect(fieldsWithIssues(false, { email: "", password, confirmation: password })).toEqual([]);
  });

  it("文字数（11・12・128・129 文字）と確認用の一致を確かめる", () => {
    const check = (value: string) =>
      fieldsWithIssues(false, { email: "", password: value, confirmation: value });
    expect(check("a".repeat(11))).toEqual(["password"]);
    expect(check("a".repeat(12))).toEqual([]);
    expect(check("a".repeat(128))).toEqual([]);
    expect(check("a".repeat(129))).toEqual(["password"]);
    expect(fieldsWithIssues(false, { email: "", password, confirmation: "other" })).toEqual([
      "confirmation",
    ]);
  });
});
