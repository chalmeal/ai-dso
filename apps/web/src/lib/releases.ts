// リリース情報。apps/web/content/releases/ の Markdown（1 リリース 1 ファイル）を読む。
// 先頭の YAML（front matter）にバージョン・日付・タイトルを書く。設計書: docs/spec/feature/personal-settings.md
import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { parseDocument } from "yaml";
import { z } from "zod";
import { logger } from "@/lib/logger";

/** ファイルの置き場所。standalone の出力には next.config.ts の outputFileTracingIncludes で含める */
export const RELEASES_DIR = path.join(process.cwd(), "content", "releases");

/** 詳細の URL の {slug}（ファイル名から拡張子を除いたもの）。英小文字・数字・ハイフン・ドットだけ */
const SLUG_PATTERN = /^[a-z0-9][a-z0-9.-]{0,99}$/;

export function isValidSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
}

const frontMatterSchema = z.strictObject({
  version: z.string().trim().min(1).max(50),
  date: z.iso.date(),
  title: z.string().trim().min(1).max(200),
});

export type ReleaseMeta = z.infer<typeof frontMatterSchema> & { slug: string };
export type Release = ReleaseMeta & { body: string };

export class ReleaseFormatError extends Error {
  constructor(
    readonly slug: string,
    reason: string,
  ) {
    super(`リリース情報の形式が不正です（${slug}）: ${reason}`);
    this.name = "ReleaseFormatError";
  }
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

/** Markdown の先頭の YAML と本文を読む。形式が不正なら ReleaseFormatError を投げる */
export function parseRelease(slug: string, text: string): Release {
  const match = FRONT_MATTER.exec(text);
  if (!match) throw new ReleaseFormatError(slug, "先頭の YAML（--- で囲む）がありません");
  let data: unknown;
  try {
    // YAML 1.2 の core スキーマ（日付は文字列のまま読む）。知らないタグなどの警告も不正として扱う
    const doc = parseDocument(match[1] ?? "", { schema: "core", logLevel: "silent" });
    if (doc.errors.length > 0 || doc.warnings.length > 0) throw new Error("invalid yaml");
    data = doc.toJS({ maxAliasCount: 0 });
  } catch {
    throw new ReleaseFormatError(slug, "YAML を読めません");
  }
  const parsed = frontMatterSchema.safeParse(data);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".") || "(全体)");
    throw new ReleaseFormatError(slug, `項目が不正です: ${fields.join(", ")}`);
  }
  return { ...parsed.data, slug, body: match[2] ?? "" };
}

/** 新しい順（日付、同じ日ならバージョンの降順） */
function compareReleases(a: ReleaseMeta, b: ReleaseMeta): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return b.version.localeCompare(a.version, "en", { numeric: true });
}

async function slugsIn(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
      .map((entry) => entry.name.slice(0, -".md".length))
      .filter(isValidSlug);
  } catch {
    return [];
  }
}

/**
 * リリース情報の一覧（新しい順）。形式が不正なファイルは一覧に出さず、ログに残す
 * （画面にはエラーを出さない。不正なファイルはテストで検出する）。
 */
export async function listReleases(dir = RELEASES_DIR): Promise<ReleaseMeta[]> {
  const releases: ReleaseMeta[] = [];
  for (const slug of await slugsIn(dir)) {
    const release = await getRelease(slug, dir);
    if (release) {
      const { version, date, title } = release;
      releases.push({ slug, version, date, title });
    }
  }
  return releases.sort(compareReleases);
}

/** 1 件のリリース情報。slug が不正・ファイルがない・形式が不正なら undefined */
export async function getRelease(slug: string, dir = RELEASES_DIR): Promise<Release | undefined> {
  // slug をファイルのパスに使う前に形式を確かめる（パス・トラバーサルの対策）
  if (!isValidSlug(slug)) return undefined;
  let text: string;
  try {
    text = await readFile(path.join(dir, `${slug}.md`), "utf8");
  } catch {
    return undefined;
  }
  try {
    return parseRelease(slug, text);
  } catch (error) {
    logger.warn("invalid release file", {
      slug,
      error: error instanceof Error ? error.message : "unknown",
    });
    return undefined;
  }
}
