import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { getRelease, isValidSlug, listReleases, parseRelease, ReleaseFormatError, RELEASES_DIR } =
  await import("@/lib/releases");

const valid = (version: string, date: string, title = "タイトル") =>
  `---\nversion: "${version}"\ndate: "${date}"\ntitle: ${title}\n---\n\n本文 ${version}\n`;

describe("content/releases の Markdown", () => {
  it("置いてあるファイルは、すべて先頭の YAML の形式が正しい", async () => {
    const { readdir, readFile } = await import("node:fs/promises");
    const files = (await readdir(RELEASES_DIR)).filter((name) => name.endsWith(".md"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const slug = file.slice(0, -".md".length);
      expect(isValidSlug(slug), `${file} のファイル名`).toBe(true);
      expect(() => parseRelease(slug, "")).toThrow();
      const text = await readFile(path.join(RELEASES_DIR, file), "utf8");
      expect(() => parseRelease(slug, text), file).not.toThrow();
    }
  });
});

describe("parseRelease", () => {
  it("先頭の YAML と本文を読む（日付は文字列のまま）", () => {
    expect(parseRelease("1.0.0", valid("1.0.0", "2026-12-01"))).toEqual({
      slug: "1.0.0",
      version: "1.0.0",
      date: "2026-12-01",
      title: "タイトル",
      body: "\n本文 1.0.0\n",
    });
    // 引用符のない日付も文字列として読む（YAML 1.2 の core スキーマ）
    const unquoted = "---\nversion: v1\ndate: 2026-12-01\ntitle: t\n---\n";
    expect(parseRelease("v1", unquoted).date).toBe("2026-12-01");
  });

  it.each([
    ["YAML がない", "# 見出しだけ\n"],
    ["項目が足りない", "---\nversion: v1\ntitle: t\n---\n"],
    ["日付の形式が違う", "---\nversion: v1\ndate: 2026/12/01\ntitle: t\n---\n"],
    ["存在しない日付", "---\nversion: v1\ndate: 2026-02-30\ntitle: t\n---\n"],
    ["知らない項目がある", "---\nversion: v1\ndate: 2026-12-01\ntitle: t\nauthor: a\n---\n"],
    ["YAML として不正", "---\nversion: [v1\ndate: 2026-12-01\n---\n"],
    ["空のタイトル", '---\nversion: v1\ndate: 2026-12-01\ntitle: ""\n---\n'],
    ["独自のタグ", "---\nversion: !!js/function v1\ndate: 2026-12-01\ntitle: t\n---\n"],
    ["エイリアス", "---\na: &x v1\nversion: *x\ndate: 2026-12-01\ntitle: t\n---\n"],
  ])("%s ときは ReleaseFormatError", (_name, text) => {
    expect(() => parseRelease("v1", text)).toThrow(ReleaseFormatError);
  });
});

describe("isValidSlug", () => {
  it.each(["0.1.0", "v1-2", "2026-12-01", "a"])("%s は使える", (slug) => {
    expect(isValidSlug(slug)).toBe(true);
  });
  it.each(["", "..", "../secret", "a/b", "A", "a_b", "a b", "%2e%2e", ".hidden", "a".repeat(101)])(
    "%s は使えない",
    (slug) => {
      expect(isValidSlug(slug)).toBe(false);
    },
  );
});

describe("listReleases・getRelease", () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "releases-"));
    await writeFile(path.join(dir, "0.9.0.md"), valid("0.9.0", "2026-11-01"));
    await writeFile(path.join(dir, "0.10.0.md"), valid("0.10.0", "2026-12-01"));
    await writeFile(path.join(dir, "0.10.1.md"), valid("0.10.1", "2026-12-01"));
    await writeFile(path.join(dir, "broken.md"), "壊れたファイル");
    await writeFile(path.join(dir, "Upper.md"), valid("9.9.9", "2027-01-01"));
    await writeFile(path.join(dir, "note.txt"), valid("9.9.8", "2027-01-01"));
  });

  it("日付の新しい順（同じ日はバージョンの降順）で、不正なファイルは一覧に出さない", async () => {
    const list = await listReleases(dir);
    expect(list.map((release) => release.slug)).toEqual(["0.10.1", "0.10.0", "0.9.0"]);
    expect(list[0]).not.toHaveProperty("body");
  });

  it("slug が不正・ファイルがない・形式が不正なら undefined", async () => {
    expect(await getRelease("0.9.0", dir)).toMatchObject({ version: "0.9.0" });
    expect(await getRelease("../0.9.0", dir)).toBeUndefined();
    expect(await getRelease("1.0.0", dir)).toBeUndefined();
    expect(await getRelease("broken", dir)).toBeUndefined();
  });

  it("ディレクトリがなければ空の一覧", async () => {
    expect(await listReleases(path.join(dir, "missing"))).toEqual([]);
  });
});
