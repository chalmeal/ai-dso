// リリース情報の本文の Markdown を表示する。
// HTML は無効にし（rehype-raw は使わない・skipHtml）、リンクは http・https だけを許す（XSS の対策）。
import type { ComponentProps } from "react";
import ReactMarkdown, { type Components } from "react-markdown";

/** http・https の URL だけを返す。それ以外（javascript: や相対パスなど）は空にする */
export function safeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

function MarkdownLink({ href, children }: ComponentProps<"a">) {
  // 許さない URL のリンクは、文字だけを表示する
  if (!href) return <span>{children}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary underline underline-offset-4"
    >
      {children}
    </a>
  );
}

const components: Components = {
  a: ({ href, children }) => <MarkdownLink href={href}>{children}</MarkdownLink>,
  h1: ({ children }) => <h2 className="mt-6 text-xl font-semibold">{children}</h2>,
  h2: ({ children }) => <h2 className="mt-6 text-lg font-semibold">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-4 font-semibold">{children}</h3>,
  p: ({ children }) => <p className="mt-3 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="mt-3 list-disc space-y-1 pl-6">{children}</ul>,
  ol: ({ children }) => <ol className="mt-3 list-decimal space-y-1 pl-6">{children}</ol>,
  code: ({ children }) => (
    <code className="rounded bg-muted px-1 py-0.5 font-mono text-sm">{children}</code>
  ),
  pre: ({ children }) => (
    <pre className="mt-3 overflow-x-auto rounded bg-muted p-3 text-sm">{children}</pre>
  ),
  blockquote: ({ children }) => (
    <blockquote className="mt-3 border-l-4 pl-4 text-muted-foreground">{children}</blockquote>
  ),
  // 画像は表示しない（外部の画像の読み込みで、閲覧の情報が外に送られないようにする）
  img: ({ alt }) => <span>{alt}</span>,
};

export function Markdown({ children }: { children: string }) {
  return (
    <div className="text-sm">
      <ReactMarkdown skipHtml urlTransform={safeUrl} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
