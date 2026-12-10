import { describe, expect, it } from "vitest";
import { readTokenFromHash } from "@/lib/fragment-token";

describe("readTokenFromHash", () => {
  it("#token= からトークンを読む", () => {
    expect(readTokenFromHash("#token=abc_DEF-123")).toBe("abc_DEF-123");
  });

  it("トークンがない・形式が違うときは undefined", () => {
    expect(readTokenFromHash("")).toBeUndefined();
    expect(readTokenFromHash("#other=1")).toBeUndefined();
    expect(readTokenFromHash("#token=")).toBeUndefined();
    expect(readTokenFromHash("#token=<script>")).toBeUndefined();
    expect(readTokenFromHash(`#token=${"a".repeat(129)}`)).toBeUndefined();
  });
});
