/**
 * What a doc can contain. Written for Crewbase.
 *
 * A doc is one of:
 *  - written: rich text from the editor, stored as a tree of blocks (the editor's JSON format)
 *  - markdown: plain markdown text (older docs; still shown and editable)
 *  - link: { external: true, url } pointing to a document somewhere else
 *
 * Everything coming from the browser goes through cleanContent, which keeps only the
 * blocks, styles and attributes we know how to show, so nothing unexpected can be stored.
 */

export type DocNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
};

export type DocKind = "written" | "markdown" | "link";

export function kindOf(content: unknown): DocKind {
  if (typeof content === "string") return "markdown";
  if (content && typeof content === "object" && (content as any).external) return "link";
  return "written";
}

export function linkOf(content: unknown): string | null {
  return content && typeof content === "object" && (content as any).external && typeof (content as any).url === "string" ? (content as any).url : null;
}

/** Only web links, in-site paths and email links are allowed. */
export function safeUrl(value: unknown, { images = false } = {}): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v || v.length > 2048) return null;
  if (/^\/(?!\/)/.test(v)) return v;
  try {
    const u = new URL(v);
    if (u.protocol === "https:" || (!images && (u.protocol === "http:" || u.protocol === "mailto:"))) return u.toString();
  } catch {}
  return null;
}

const ALIGN = new Set(["left", "center", "right", "justify"]);
const MARKS = new Set(["bold", "italic", "underline", "strike", "code", "link"]);
const BLOCKS = new Set([
  "doc", "paragraph", "heading", "text", "bulletList", "orderedList", "listItem", "taskList", "taskItem",
  "blockquote", "codeBlock", "hardBreak", "horizontalRule", "image",
]);

export class ContentError extends Error {}

/** Clean editor content, or throw ContentError with a message for the person. */
function cleanTree(root: unknown): DocNode {
  let nodes = 0;
  let chars = 0;
  const walk = (n: any, depth: number): DocNode | null => {
    if (!n || typeof n !== "object" || typeof n.type !== "string") return null;
    if (depth > 30) throw new ContentError("This doc is nested too deeply");
    if (++nodes > 20000) throw new ContentError("This doc is too long");
    // Older docs used a different image block name; treat it as a normal image
    const type = n.type === "resizableImage" ? "image" : n.type;
    if (!BLOCKS.has(type)) return null;

    if (type === "text") {
      const text = typeof n.text === "string" ? n.text : "";
      if (!text) return null;
      chars += text.length;
      if (chars > 200_000) throw new ContentError("This doc is too long (200,000 characters at most)");
      const marks = (Array.isArray(n.marks) ? n.marks : [])
        .filter((m: any) => m && MARKS.has(m.type))
        .map((m: any) => {
          if (m.type !== "link") return { type: m.type };
          const href = safeUrl(m.attrs?.href);
          return href ? { type: "link", attrs: { href } } : null;
        })
        .filter(Boolean);
      return marks.length ? { type, text, marks } : { type, text };
    }

    const out: DocNode = { type };
    const a = n.attrs || {};
    const attrs: Record<string, unknown> = {};
    if ((type === "paragraph" || type === "heading") && ALIGN.has(a.textAlign) && a.textAlign !== "left") attrs.textAlign = a.textAlign;
    if (type === "heading") attrs.level = [1, 2, 3, 4].includes(Number(a.level)) ? Number(a.level) : 2;
    if (type === "orderedList" && Number.isInteger(a.start) && a.start > 1 && a.start < 100000) attrs.start = a.start;
    if (type === "taskItem") attrs.checked = a.checked === true;
    if (type === "codeBlock" && typeof a.language === "string" && /^[a-z0-9+#-]{1,20}$/i.test(a.language)) attrs.language = a.language;
    if (type === "image") {
      const src = safeUrl(a.src, { images: true });
      if (!src) return null;
      attrs.src = src;
      if (typeof a.alt === "string" && a.alt) attrs.alt = a.alt.slice(0, 300);
      const width = parseInt(String(a.width ?? ""), 10);
      if (width >= 40 && width <= 2000) attrs.width = width;
    }
    if (Object.keys(attrs).length) out.attrs = attrs;

    if (Array.isArray(n.content) && type !== "image" && type !== "hardBreak" && type !== "horizontalRule") {
      const kids = n.content.map((c: any) => walk(c, depth + 1)).filter(Boolean) as DocNode[];
      if (kids.length) out.content = kids;
    }
    return out;
  };
  const doc = walk(root, 0);
  if (!doc || doc.type !== "doc") throw new ContentError("That doc couldn't be read");
  return doc;
}

/** Check and clean a doc's content from the browser. Returns what to store. */
export function cleanContent(kind: unknown, content: unknown): DocNode | string | { external: true; url: string } {
  if (kind === "link") {
    const url = typeof content === "string" ? content.trim() : "";
    if (!/^https:\/\//i.test(url)) throw new ContentError("Links must start with https://");
    const safe = safeUrl(url);
    if (!safe) throw new ContentError("That link isn't a valid web address");
    return { external: true, url: safe };
  }
  if (kind === "markdown") {
    if (typeof content !== "string") throw new ContentError("That doc couldn't be read");
    if (content.length > 200_000) throw new ContentError("This doc is too long (200,000 characters at most)");
    return content;
  }
  if (kind === "written") {
    if (JSON.stringify(content ?? null).length > 2_000_000) throw new ContentError("This doc is too long");
    return cleanTree(content);
  }
  throw new ContentError("Choose what kind of doc this is");
}

/** A short plain-text preview of a doc, for lists and cards. */
export function previewOf(content: unknown, max = 160): string {
  if (typeof content === "string") {
    return content
      .replace(/<[^>]*>/g, " ")
      .replace(/\]\([^)]*\)/g, " ")
      .replace(/[#>*_`~\[\]()!|-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max);
  }
  if (kindOf(content) === "link") return linkOf(content) || "";
  let out = "";
  const walk = (n: any) => {
    if (!n || out.length > max) return;
    if (typeof n.text === "string") out += n.text;
    if (Array.isArray(n.content)) {
      n.content.forEach(walk);
      if (["paragraph", "heading", "listItem", "taskItem", "blockquote"].includes(n.type)) out += " ";
    }
  };
  walk(content);
  return out.replace(/\s+/g, " ").trim().slice(0, max);
}

/** Roughly how long a doc takes to read, in minutes (at least 1). */
export function readingMinutes(content: unknown): number {
  const text = typeof content === "string" ? content : previewOf(content, 1_000_000);
  return Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 220));
}
