import { describe, expect, it } from "vitest";
import { emailErrorFromDetails, parseLoginReason, passwordErrorFromDetails } from "@/lib/messages";

describe("parseLoginReason", () => {
  it("決めた値だけを受け付け、それ以外は無視する", () => {
    expect(parseLoginReason("logged_out")).toBe("logged_out");
    expect(parseLoginReason("expired")).toBe("expired");
    expect(parseLoginReason("toString")).toBeUndefined();
    expect(parseLoginReason("<script>")).toBeUndefined();
    expect(parseLoginReason(["logged_out"])).toBeUndefined();
    expect(parseLoginReason(undefined)).toBeUndefined();
  });
});

describe("passwordErrorFromDetails", () => {
  it("対象の項目の理由からメッセージを決める", () => {
    expect(
      passwordErrorFromDetails(
        [{ field: "newPassword", reason: "common_password" }],
        "newPassword",
      ),
    ).toContain("よく使われている");
    expect(
      passwordErrorFromDetails([{ field: "password", reason: "too_short" }], "password"),
    ).toContain("12〜128");
  });

  it("別の項目・知らない理由は undefined", () => {
    expect(
      passwordErrorFromDetails([{ field: "token", reason: "too_short" }], "password"),
    ).toBeUndefined();
    expect(
      passwordErrorFromDetails([{ field: "password", reason: "x" }], "password"),
    ).toBeUndefined();
    expect(passwordErrorFromDetails(["bad"], "password")).toBeUndefined();
  });
});

describe("emailErrorFromDetails", () => {
  it("email_mismatch は招待されたメールアドレスの入力を求め、それ以外の理由は形式のメッセージ", () => {
    expect(emailErrorFromDetails([{ field: "email", reason: "email_mismatch" }])).toBe(
      "招待されたメールアドレスを入力してください。",
    );
    expect(emailErrorFromDetails([{ field: "email", reason: "invalid_format" }])).toBe(
      "メールアドレスを正しい形式で入力してください。",
    );
    expect(emailErrorFromDetails([{ field: "password", reason: "too_short" }])).toBeUndefined();
  });
});
