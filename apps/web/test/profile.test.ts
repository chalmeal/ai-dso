import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { callBackend } from "@/lib/backend";
import { formatDate, formatDateTime } from "@/lib/datetime";
import { mfaCodeSchema, nameSchema } from "@/lib/profile-schema";

describe("ユーザー名の入力チェック", () => {
  it("前後の空白を除いて 1〜50 文字", () => {
    expect(nameSchema.parse("  山田 花子  ")).toBe("山田 花子");
    expect(nameSchema.safeParse("   ").success).toBe(false);
    expect(nameSchema.safeParse("a".repeat(50)).success).toBe(true);
    expect(nameSchema.safeParse("a".repeat(51)).success).toBe(false);
  });
  it("制御文字を受け付けない", () => {
    expect(nameSchema.safeParse("a\u0000b").success).toBe(false);
    expect(nameSchema.safeParse("a\nb").success).toBe(false);
  });
  it("確認コードは 6 桁の数字", () => {
    expect(mfaCodeSchema.safeParse("012345").success).toBe(true);
    expect(mfaCodeSchema.safeParse("12345").success).toBe(false);
    expect(mfaCodeSchema.safeParse("１２３４５６").success).toBe(false);
  });
});

describe("日時の表示", () => {
  it("指定したタイムゾーンで YYYY/MM/DD HH:mm にする", () => {
    expect(formatDateTime("2026-12-09T15:05:00.000Z", "Asia/Tokyo")).toBe("2026/12/10 00:05");
    expect(formatDateTime("2026-12-09T15:05:00.000Z", "UTC")).toBe("2026/12/09 15:05");
    expect(formatDateTime("not a date", "UTC")).toBe("");
    expect(formatDate("2026-12-01")).toBe("2026/12/01");
  });
});

describe("callBackend（FormData）", () => {
  it("FormData は JSON にせず、Content-Type を fetch に任せる", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ hasAvatar: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    const body = new FormData();
    body.append("file", new Blob([new Uint8Array([1, 2, 3])]), "avatar");
    const res = await callBackend(
      { baseUrl: "http://backend.test", fetch: fetchMock },
      "/me/avatar",
      {
        method: "PUT",
        body,
        schema: z.object({ hasAvatar: z.boolean() }),
      },
    );
    expect(res.ok).toBe(true);
    const init = (fetchMock.mock.calls[0] as unknown as [URL, RequestInit])[1];
    expect(init.body).toBe(body);
    expect(init.headers).not.toHaveProperty("Content-Type");
  });
});
