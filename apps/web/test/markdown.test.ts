import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown, safeUrl } from "@/components/markdown";

const render = (text: string) => renderToStaticMarkup(createElement(Markdown, null, text));

describe("Markdown（リリース情報の本文）", () => {
  it("HTML を描画しない", () => {
    const html = render('前 <script>alert(1)</script> <img src="x" onerror="alert(1)"> 後');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("<img");
  });

  it("http・https のリンクは新しいタブで開き、rel を付ける", () => {
    const html = render("[例](https://example.com/a?b=1)");
    expect(html).toContain('href="https://example.com/a?b=1"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "/relative",
    "//evil.example.com",
  ])("%s のリンクは href を付けない", (url) => {
    const html = render(`[リンク](${url})`);
    expect(html).not.toContain("href=");
    expect(html).toContain("リンク");
  });

  it("画像は表示せず、代わりの文字だけを出す", () => {
    const html = render("![説明](https://example.com/a.png)");
    expect(html).not.toContain("<img");
    expect(html).toContain("説明");
  });

  it("safeUrl は http・https だけを返す", () => {
    expect(safeUrl("http://example.com")).toBe("http://example.com/");
    expect(safeUrl("ftp://example.com")).toBe("");
    expect(safeUrl("mailto:a@example.com")).toBe("");
  });
});
