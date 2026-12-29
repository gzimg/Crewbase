import { Fragment, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import { IconCheck } from "@tabler/icons-react";
import { safeUrl, type DocNode } from "@/lib/docs/content";

/**
 * Shows a doc's content. Written for Crewbase.
 * Written docs are drawn block by block as React elements (no raw HTML), so stored content
 * can't inject anything into the page. Markdown docs go through a sanitising renderer.
 */

const ALIGN: Record<string, string> = { center: "text-center", right: "text-right", justify: "text-justify" };

function withMarks(text: string, marks: DocNode["marks"] = [], key: string | number): ReactNode {
  return (marks || []).reduce<ReactNode>((node, m, i) => {
    const k = `${key}-${i}`;
    switch (m.type) {
      case "bold":
        return <strong key={k}>{node}</strong>;
      case "italic":
        return <em key={k}>{node}</em>;
      case "underline":
        return <u key={k}>{node}</u>;
      case "strike":
        return <s key={k}>{node}</s>;
      case "code":
        return <code key={k}>{node}</code>;
      case "link": {
        const href = safeUrl(m.attrs?.href);
        if (!href) return node;
        const outside = !href.startsWith("/");
        return (
          <a key={k} href={href} {...(outside ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}>
            {node}
          </a>
        );
      }
      default:
        return node;
    }
  }, text);
}

function Block({ node, k }: { node: DocNode; k: string | number }): ReactNode {
  const kids = (node.content || []).map((c, i) => <Block key={i} node={c} k={`${k}.${i}`} />);
  const align = ALIGN[String(node.attrs?.textAlign || "")] || undefined;
  switch (node.type) {
    case "doc":
      return <>{(node.content || []).map((c, i) => <Block key={i} node={c} k={String(i)} />)}</>;
    case "text":
      return withMarks(node.text || "", node.marks, k);
    case "paragraph":
      return <p className={align}>{kids.length ? kids : <br />}</p>;
    case "heading": {
      const level = Number(node.attrs?.level) || 2;
      const Tag = (`h${Math.min(4, Math.max(1, level))}` as unknown) as "h2";
      // Top-level headings get an anchor, for the "On this page" list and shareable links
      const anchor = /^\d+$/.test(String(k)) ? `section-${k}` : undefined;
      return (
        <Tag id={anchor} className={`${align || ""} scroll-mt-24`}>
          {kids}
        </Tag>
      );
    }
    case "bulletList":
      return <ul>{kids}</ul>;
    case "orderedList":
      return <ol start={Number(node.attrs?.start) || undefined}>{kids}</ol>;
    case "listItem":
      return <li>{kids}</li>;
    case "taskList":
      return <ul className="not-prose my-4 space-y-2 pl-0">{kids}</ul>;
    case "taskItem": {
      const done = node.attrs?.checked === true;
      return (
        <li className="flex list-none items-start gap-3">
          <span
            className={`mt-1 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border ${
              done ? "border-crew-500 bg-crew-500 text-white" : "border-zinc-300 dark:border-zinc-600"
            }`}
            role="img"
            aria-label={done ? "Done" : "Not done"}
          >
            {done && <IconCheck className="h-3 w-3" stroke={3} />}
          </span>
          <div className={`min-w-0 flex-1 [&>p]:my-0 ${done ? "text-zinc-400 line-through" : ""}`}>{kids}</div>
        </li>
      );
    }
    case "blockquote":
      return <blockquote>{kids}</blockquote>;
    case "codeBlock":
      return (
        <pre>
          <code>{(node.content || []).map((c) => c.text || "").join("")}</code>
        </pre>
      );
    case "hardBreak":
      return <br />;
    case "horizontalRule":
      return <hr />;
    case "image": {
      const src = safeUrl(node.attrs?.src, { images: true });
      if (!src) return null;
      const width = Number(node.attrs?.width) || undefined;
      return <img src={src} alt={String(node.attrs?.alt || "")} loading="lazy" className="rounded-2xl" style={width ? { width, maxWidth: "100%" } : { maxWidth: "100%" }} />;
    }
    default:
      return kids.length ? <Fragment>{kids}</Fragment> : null;
  }
}

/** The top-level headings of a written doc, for an "On this page" list. */
export function outlineOf(content: unknown): { id: string; text: string; level: number }[] {
  if (!content || typeof content !== "object" || !Array.isArray((content as DocNode).content)) return [];
  const text = (n: DocNode): string => (n.text || "") + (n.content || []).map(text).join("");
  return ((content as DocNode).content || [])
    .map((n, i) => (n.type === "heading" ? { id: `section-${i}`, text: text(n).trim(), level: Number(n.attrs?.level) || 2 } : null))
    .filter((h): h is { id: string; text: string; level: number } => !!h && !!h.text);
}

export const proseClass =
  "prose prose-zinc max-w-none dark:prose-invert prose-headings:font-display prose-headings:tracking-tight prose-h1:text-3xl prose-a:text-crew-700 dark:prose-a:text-crew-300 prose-img:my-6 prose-pre:rounded-2xl prose-pre:bg-zinc-900 prose-blockquote:border-crew-500 prose-code:before:content-none prose-code:after:content-none";

export default function DocContent({ content }: { content: unknown }) {
  if (typeof content === "string") {
    return (
      <div className={proseClass}>
        <ReactMarkdown rehypePlugins={[rehypeSanitize]}>{content}</ReactMarkdown>
      </div>
    );
  }
  if (!content || typeof content !== "object") return null;
  return (
    <div className={proseClass}>
      <Block node={content as DocNode} k="0" />
    </div>
  );
}
