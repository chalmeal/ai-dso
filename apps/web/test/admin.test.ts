// 管理者設定の画面の部品（クエリ・期間・処理時間・表示名・入力チェック・保存のメッセージ）のテスト
import { describe, expect, it } from "vitest";
import { eventDuration, formatDuration } from "@/lib/admin/duration";
import { AUDIT_ACTION_LABELS, labelOf, targetText } from "@/lib/admin/labels";
import {
  nextSort,
  pageWindow,
  pickQuery,
  toQueryString,
  USER_QUERY_KEYS,
} from "@/lib/admin/list-query";
import { checkPeriod, isoToLocalInput, localInputToIso } from "@/lib/admin/period";
import type { AdminUser } from "@/lib/admin/schemas";
import {
  changedValues,
  EMAIL_MESSAGE,
  ROLE_MESSAGE,
  savedMessage,
  userCreateSchema,
} from "@/lib/admin/user-form";

describe("一覧のクエリ", () => {
  it("決めた項目の、空でない最初の値だけを取り出す", () => {
    expect(
      pickQuery(
        { q: "taro", role: ["admin", "normal"], status: "", other: "x", sort: undefined },
        USER_QUERY_KEYS,
      ),
    ).toEqual({ q: "taro", role: "admin" });
  });

  it("長すぎる値は渡さない", () => {
    expect(pickQuery({ q: "a".repeat(301) }, USER_QUERY_KEYS)).toEqual({});
  });

  it("クエリの文字列を作る（値はエンコードする）", () => {
    expect(toQueryString({ q: "a&b=c", page: 2, role: undefined, status: "" })).toBe(
      "?q=a%26b%3Dc&page=2",
    );
    expect(toQueryString({})).toBe("");
  });

  it("ページの番号は前後 1 ページと最初・最後で、間は省略する", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
    expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it("並び替えは、同じ列なら昇順と降順を入れ替え、日時は新しい順から始める", () => {
    expect(nextSort("-createdAt", "createdAt")).toBe("createdAt");
    expect(nextSort("createdAt", "createdAt")).toBe("-createdAt");
    expect(nextSort("-createdAt", "name")).toBe("name");
    expect(nextSort("-createdAt", "lastLoginAt")).toBe("-lastLoginAt");
  });
});

describe("期間", () => {
  it("datetime-local と ISO 8601 を相互に変える", () => {
    const iso = localInputToIso("2026-12-10T09:30");
    expect(iso).toMatch(/Z$/);
    expect(isoToLocalInput(iso)).toBe("2026-12-10T09:30");
    expect(localInputToIso("2026-12-10")).toBeUndefined();
    expect(localInputToIso("<script>")).toBeUndefined();
    expect(isoToLocalInput("not a date")).toBe("");
  });

  it("空なら既定の期間、終了が開始より前・366 日を超えるときは不正", () => {
    const now = new Date("2026-12-10T00:00:00Z");
    expect(checkPeriod("", "", now)).toEqual({ ok: true, from: undefined, to: undefined });
    expect(checkPeriod("2026-12-10T10:00", "2026-12-10T09:00", now)).toEqual({ ok: false });
    expect(checkPeriod("2025-01-01T00:00", "2026-12-01T00:00", now)).toEqual({ ok: false });
    expect(checkPeriod("2026-12-01T00:00", "2026-12-05T00:00", now).ok).toBe(true);
    expect(checkPeriod("2026-13-01", "", now)).toEqual({ ok: false });
  });
});

describe("処理時間", () => {
  it("時間の長さで単位を変える", () => {
    expect(formatDuration(500)).toBe("1 秒未満");
    expect(formatDuration(12_000)).toBe("12 秒");
    expect(formatDuration(125_000)).toBe("2 分 5 秒");
    expect(formatDuration(3_900_000)).toBe("1 時間 5 分");
  });

  it("実行中は経過時間で、1 時間を超えたら注意にする", () => {
    const now = new Date("2026-12-10T02:00:01Z");
    const running = { status: "started", startedAt: "2026-12-10T01:00:00Z", finishedAt: null };
    expect(eventDuration(running, now)).toMatchObject({ running: true, longRunning: true });
    const done = {
      status: "succeeded",
      startedAt: "2026-12-10T00:00:00Z",
      finishedAt: "2026-12-10T00:00:02Z",
    };
    expect(eventDuration(done, now)).toEqual({ text: "2 秒", running: false, longRunning: false });
  });
});

describe("表示名", () => {
  it("知らない値はそのまま表示する", () => {
    expect(labelOf(AUDIT_ACTION_LABELS, "login")).toBe("ログイン");
    expect(labelOf(AUDIT_ACTION_LABELS, "new_action")).toBe("new_action");
    expect(labelOf(AUDIT_ACTION_LABELS, "toString")).toBe("toString");
  });

  it("監査ログの対象", () => {
    expect(targetText({ targetType: "user", targetId: "abc" })).toBe("ユーザー #abc");
    expect(targetText({ targetType: null, targetId: null })).toBe("—");
  });
});

describe("ユーザーの入力チェック", () => {
  it("メールアドレス・ロールの誤りは画面の設計書のメッセージにする", () => {
    const result = userCreateSchema.safeParse({ name: "太郎", email: "x", role: "owner" });
    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((issue) => issue.message);
    expect(messages).toContain(EMAIL_MESSAGE);
    expect(messages).toContain(ROLE_MESSAGE);
  });
});

describe("ユーザーの保存", () => {
  const user: AdminUser = {
    id: "a".repeat(20),
    name: "太郎",
    email: "taro@example.com",
    role: "normal",
    status: "active",
    isMfaEnabled: false,
    hasAvatar: false,
    avatarUpdatedAt: null,
    lastLoginAt: null,
    createdAt: "2026-12-10T00:00:00Z",
    updatedAt: "2026-12-10T00:00:00Z",
  };
  const form = {
    name: "太郎",
    email: "taro@example.com",
    role: "normal",
    status: "active",
  } as const;

  it("変えた項目だけを送る（前後の空白・大文字小文字の違いは変更としない）", () => {
    expect(changedValues(form, { ...form, name: " 太郎 ", email: "TARO@example.com" })).toEqual({});
    expect(changedValues(form, { ...form, role: "admin", status: "disabled" })).toEqual({
      role: "admin",
      status: "disabled",
    });
  });

  it("無効から招待中に戻したとき・招待中のメールアドレスを変えたときは、招待の結果で文を変える", () => {
    const disabled = { ...user, status: "disabled" as const };
    const invited = { ...user, status: "invited" as const };
    expect(savedMessage(disabled, { status: "active" }, invited, true).text).toContain(
      "パスワードが未設定のため",
    );
    expect(savedMessage(invited, { email: "new@example.com" }, invited, true).text).toContain(
      "新しいメールアドレスに招待メール",
    );
    expect(savedMessage(invited, { email: "new@example.com" }, invited, false).type).toBe("error");
    expect(savedMessage(user, { name: "次郎" }, user, false)).toEqual({
      type: "success",
      text: "ユーザーの情報を保存しました。",
    });
  });
});
