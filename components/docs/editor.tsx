import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Image from "@tiptap/extension-image";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import {
  IconArrowLeft,
  IconBold,
  IconItalic,
  IconUnderline,
  IconStrikethrough,
  IconH1,
  IconH2,
  IconH3,
  IconList,
  IconListNumbers,
  IconListCheck,
  IconQuote,
  IconCode,
  IconLink,
  IconPhoto,
  IconSeparatorHorizontal,
  IconAlignLeft,
  IconAlignCenter,
  IconAlignRight,
  IconArrowBackUp,
  IconArrowForwardUp,
  IconFileText,
  IconExternalLink,
  IconMarkdown,
  IconLoader2,
  IconCheck,
} from "@tabler/icons-react";
import { proseClass } from "@/components/docs/render";
import type { DocKind } from "@/lib/docs/content";

/**
 * The doc editor, used for new docs and for editing. Written for Crewbase.
 * A doc is written in the rich editor, or is a link to a document elsewhere.
 * Older markdown docs open in a markdown box, with a one-click switch to the rich editor.
 */

type Option = { id: string; name: string };
export type EditorDoc = {
  id?: string;
  name: string;
  kind: DocKind;
  content: unknown;
  roles: string[];
  departments: string[];
};

type Props = {
  workspaceId: string;
  initial?: EditorDoc;
  roles: Option[];
  departments: Option[];
  folders?: Option[];
  defaultFolderId?: string | null;
};

// Images keep a width so they can be shown smaller than full size
const SizedImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el) => el.getAttribute("width"),
        renderHTML: (attrs) => (attrs.width ? { width: attrs.width } : {}),
      },
    };
  },
});

function ToolButton({ label, active, onClick, children, disabled }: { label: string; active?: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors disabled:opacity-30 ${
        active ? "bg-crew-500/15 text-crew-700 dark:text-crew-300" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

const Divider = () => <span className="mx-1 h-6 w-px shrink-0 bg-zinc-900/10 dark:bg-white/10" aria-hidden="true" />;

function Toolbar({ editor }: { editor: Editor }) {
  const [popover, setPopover] = useState<null | "link" | "image">(null);
  const [value, setValue] = useState("");
  const [width, setWidth] = useState("");
  const [, force] = useState(0);
  useEffect(() => {
    const update = () => force((n) => n + 1);
    editor.on("transaction", update);
    return () => {
      editor.off("transaction", update);
    };
  }, [editor]);

  const open = (kind: "link" | "image") => {
    setValue(kind === "link" ? editor.getAttributes("link").href || "" : "");
    setWidth("");
    setPopover(popover === kind ? null : kind);
  };
  const applyLink = () => {
    const href = value.trim();
    if (!href) editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else if (!/^(https?:\/\/|mailto:|\/)/i.test(href)) return toast.error("Links start with https://, http://, mailto: or /");
    else editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setPopover(null);
  };
  const applyImage = () => {
    const src = value.trim();
    if (!/^https:\/\//i.test(src)) return toast.error("Image links must start with https://");
    const w = parseInt(width, 10);
    editor.chain().focus().setImage({ src, ...(w >= 40 && w <= 2000 ? { width: w } : {}) } as any).run();
    setPopover(null);
  };
  const c = () => editor.chain().focus();

  return (
    <div className="sticky top-0 z-20 -mx-1 border-b border-zinc-900/[0.06] bg-white/90 px-1 py-2 backdrop-blur dark:border-white/[0.06] dark:bg-zinc-900/90">
      <div className="flex items-center gap-0.5 overflow-x-auto" role="toolbar" aria-label="Formatting">
        <ToolButton label="Large heading" active={editor.isActive("heading", { level: 1 })} onClick={() => c().toggleHeading({ level: 1 }).run()}><IconH1 className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Heading" active={editor.isActive("heading", { level: 2 })} onClick={() => c().toggleHeading({ level: 2 }).run()}><IconH2 className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Small heading" active={editor.isActive("heading", { level: 3 })} onClick={() => c().toggleHeading({ level: 3 }).run()}><IconH3 className="h-[18px] w-[18px]" /></ToolButton>
        <Divider />
        <ToolButton label="Bold" active={editor.isActive("bold")} onClick={() => c().toggleBold().run()}><IconBold className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Italic" active={editor.isActive("italic")} onClick={() => c().toggleItalic().run()}><IconItalic className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Underline" active={editor.isActive("underline")} onClick={() => c().toggleUnderline().run()}><IconUnderline className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Strikethrough" active={editor.isActive("strike")} onClick={() => c().toggleStrike().run()}><IconStrikethrough className="h-[18px] w-[18px]" /></ToolButton>
        <Divider />
        <ToolButton label="Bulleted list" active={editor.isActive("bulletList")} onClick={() => c().toggleBulletList().run()}><IconList className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => c().toggleOrderedList().run()}><IconListNumbers className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Checklist" active={editor.isActive("taskList")} onClick={() => c().toggleTaskList().run()}><IconListCheck className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Quote" active={editor.isActive("blockquote")} onClick={() => c().toggleBlockquote().run()}><IconQuote className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Code block" active={editor.isActive("codeBlock")} onClick={() => c().toggleCodeBlock().run()}><IconCode className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Divider line" onClick={() => c().setHorizontalRule().run()}><IconSeparatorHorizontal className="h-[18px] w-[18px]" /></ToolButton>
        <Divider />
        <ToolButton label="Link" active={editor.isActive("link") || popover === "link"} onClick={() => open("link")}><IconLink className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Image" active={popover === "image"} onClick={() => open("image")}><IconPhoto className="h-[18px] w-[18px]" /></ToolButton>
        <Divider />
        <ToolButton label="Align left" active={editor.isActive({ textAlign: "left" })} onClick={() => c().setTextAlign("left").run()}><IconAlignLeft className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Align centre" active={editor.isActive({ textAlign: "center" })} onClick={() => c().setTextAlign("center").run()}><IconAlignCenter className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Align right" active={editor.isActive({ textAlign: "right" })} onClick={() => c().setTextAlign("right").run()}><IconAlignRight className="h-[18px] w-[18px]" /></ToolButton>
        <Divider />
        <ToolButton label="Undo" disabled={!editor.can().undo()} onClick={() => c().undo().run()}><IconArrowBackUp className="h-[18px] w-[18px]" /></ToolButton>
        <ToolButton label="Redo" disabled={!editor.can().redo()} onClick={() => c().redo().run()}><IconArrowForwardUp className="h-[18px] w-[18px]" /></ToolButton>
      </div>

      {popover && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            popover === "link" ? applyLink() : applyImage();
          }}
          className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-zinc-50 p-2 dark:bg-zinc-800"
        >
          <label className="sr-only" htmlFor="doc-popover-url">{popover === "link" ? "Link address" : "Image address"}</label>
          <input
            id="doc-popover-url"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={popover === "link" ? "https://… (leave empty to remove the link)" : "https://… image address"}
            className="h-10 min-w-0 flex-1 rounded-xl border-0 bg-white px-3 text-sm ring-1 ring-zinc-900/10 focus:ring-2 focus:ring-crew-500 dark:bg-zinc-900 dark:text-white dark:ring-white/10"
          />
          {popover === "image" && (
            <>
              <label className="sr-only" htmlFor="doc-popover-width">Width in pixels</label>
              <input id="doc-popover-width" value={width} onChange={(e) => setWidth(e.target.value.replace(/\D/g, ""))} placeholder="Width (optional)" className="h-10 w-36 rounded-xl border-0 bg-white px-3 text-sm ring-1 ring-zinc-900/10 focus:ring-2 focus:ring-crew-500 dark:bg-zinc-900 dark:text-white dark:ring-white/10" />
            </>
          )}
          <button type="submit" className="h-10 rounded-full bg-crew-500 px-4 text-sm font-semibold text-white hover:bg-crew-600">
            {popover === "link" ? "Set link" : "Add image"}
          </button>
          <button type="button" onClick={() => setPopover(null)} className="h-10 rounded-full px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-700">
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}

function Chips({ label, options, selected, onChange, empty }: { label: string; options: Option[]; selected: string[]; onChange: (ids: string[]) => void; empty: string }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-zinc-900 dark:text-white">{label}</legend>
      {options.length === 0 ? (
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">{empty}</p>
      ) : (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {options.map((o) => {
            const on = selected.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? selected.filter((x) => x !== o.id) : [...selected, o.id])}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition-colors ${
                  on ? "bg-crew-500 text-white ring-crew-500" : "bg-white text-zinc-700 ring-zinc-900/10 hover:bg-zinc-50 dark:bg-zinc-800 dark:text-zinc-200 dark:ring-white/10 dark:hover:bg-zinc-700"
                }`}
              >
                {on && <IconCheck className="h-3.5 w-3.5" stroke={3} />}
                {o.name}
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

export default function DocEditor({ workspaceId, initial, roles, departments, folders = [], defaultFolderId = null }: Props) {
  const router = useRouter();
  const editing = !!initial?.id;
  const [name, setName] = useState(initial?.name || "");
  const [kind, setKind] = useState<DocKind>(initial?.kind || "written");
  const [markdown, setMarkdown] = useState(initial?.kind === "markdown" ? String(initial.content || "") : "");
  const [url, setUrl] = useState(initial?.kind === "link" ? String((initial.content as any)?.url || "") : "");
  const [shareRoles, setShareRoles] = useState<string[]>(initial?.roles || []);
  const [shareDepts, setShareDepts] = useState<string[]>(initial?.departments || []);
  const [folderId, setFolderId] = useState<string>(defaultFolderId || "");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true, protocols: ["https", "http", "mailto"] } }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      SizedImage.configure({ inline: false, allowBase64: false }),
      TaskList,
      TaskItem.configure({ nested: true }),
    ],
    content: initial?.kind === "written" && initial.content ? (initial.content as any) : "",
    editorProps: { attributes: { class: `${proseClass} min-h-[50vh] py-6 focus:outline-none`, "aria-label": "Doc content" } },
    onUpdate: () => setDirty(true),
  });

  // Warn before leaving with unsaved changes
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty && !saving) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saving]);

  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [name]);

  const convertMarkdown = () => {
    if (!editor) return;
    const html = renderToStaticMarkup(<ReactMarkdown rehypePlugins={[rehypeSanitize]}>{markdown}</ReactMarkdown>);
    editor.commands.setContent(html);
    setKind("written");
    setDirty(true);
    toast.success("Switched to the rich editor. Check it over, then save.");
  };

  const save = async () => {
    if (!name.trim()) {
      titleRef.current?.focus();
      return toast.error("Give this doc a title");
    }
    if (!shareRoles.length && !shareDepts.length) return toast.error("Choose at least one role or department to share this with");
    let content: unknown;
    if (kind === "link") {
      if (!/^https:\/\//i.test(url.trim())) return toast.error("Links must start with https://");
      content = url.trim();
    } else if (kind === "markdown") content = markdown;
    else {
      if (!editor || editor.isEmpty) return toast.error("Write something first");
      content = editor.getJSON();
    }
    setSaving(true);
    try {
      const payload = { name: name.trim(), kind, content, roles: shareRoles, departments: shareDepts, ...(!editing && folderId ? { folderId } : {}) };
      const r = editing
        ? await axios.post(`/api/workspace/${workspaceId}/guides/${initial!.id}/update`, payload)
        : await axios.post(`/api/workspace/${workspaceId}/guides/create`, payload);
      setDirty(false);
      toast.success(editing ? "Saved" : "Doc created");
      router.push(`/workspace/${workspaceId}/docs/${r.data.document.id}`);
    } catch (e: any) {
      setSaving(false);
      toast.error(e?.response?.data?.error || "That didn't save. Try again.");
    }
  };

  // Ctrl/Cmd+S saves
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const kinds = useMemo(
    () =>
      [
        { id: "written" as const, label: "Written", icon: IconFileText },
        ...(initial?.kind === "markdown" ? [{ id: "markdown" as const, label: "Markdown", icon: IconMarkdown }] : []),
        { id: "link" as const, label: "Link", icon: IconExternalLink },
      ],
    [initial?.kind]
  );
  const backHref = editing ? `/workspace/${workspaceId}/docs/${initial!.id}` : `/workspace/${workspaceId}/docs`;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6">
      <Toaster position="bottom-center" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={backHref} className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white">
          <IconArrowLeft className="h-4 w-4" />
          {editing ? "Back to doc" : "All docs"}
        </Link>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-zinc-500 sm:inline dark:text-zinc-400">{dirty ? "Unsaved changes" : editing ? "No changes yet" : ""}</span>
          <button onClick={save} disabled={saving} className="inline-flex h-11 items-center gap-2 rounded-full bg-crew-500 px-6 text-sm font-semibold text-white hover:bg-crew-600 disabled:opacity-60">
            {saving && <IconLoader2 className="h-4 w-4 animate-spin" />}
            {editing ? "Save changes" : "Create doc"}
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Writing */}
        <div className="min-w-0 rounded-[24px] bg-white px-5 pb-6 pt-6 shadow-sm ring-1 ring-zinc-900/5 sm:px-10 dark:bg-zinc-900 dark:ring-white/[0.06]">
          <label htmlFor="doc-title" className="sr-only">Title</label>
          <textarea
            id="doc-title"
            ref={titleRef}
            rows={1}
            value={name}
            maxLength={120}
            onChange={(e) => {
              setName(e.target.value.replace(/\n/g, ""));
              setDirty(true);
            }}
            placeholder="Untitled doc"
            className="block w-full resize-none border-0 bg-transparent p-0 font-display text-[34px] font-extrabold leading-tight tracking-tight text-zinc-950 placeholder-zinc-300 focus:outline-none focus:ring-0 sm:text-[40px] dark:text-white dark:placeholder-zinc-600"
          />

          <div className="mt-5 inline-flex rounded-full bg-zinc-100 p-1 dark:bg-zinc-800" role="radiogroup" aria-label="Doc type">
            {kinds.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={kind === id}
                onClick={() => {
                  setKind(id);
                  setDirty(true);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                  kind === id ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-white" : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>

          {kind === "written" && (
            <div className="mt-4">
              {editor ? <Toolbar editor={editor} /> : <div className="h-[53px]" />}
              <EditorContent editor={editor} />
            </div>
          )}

          {kind === "markdown" && (
            <div className="mt-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-crew-500/10 px-4 py-3 text-sm text-crew-900 dark:text-crew-100">
                <span>This doc was written in markdown. You can keep editing it here, or switch it to the rich editor.</span>
                <button type="button" onClick={convertMarkdown} className="rounded-full bg-crew-500 px-4 py-1.5 font-semibold text-white hover:bg-crew-600">
                  Switch to rich editor
                </button>
              </div>
              <label htmlFor="doc-markdown" className="sr-only">Markdown</label>
              <textarea
                id="doc-markdown"
                value={markdown}
                onChange={(e) => {
                  setMarkdown(e.target.value);
                  setDirty(true);
                }}
                className="mt-4 block min-h-[50vh] w-full rounded-2xl border-0 bg-zinc-50 p-4 font-mono text-sm leading-relaxed text-zinc-900 ring-1 ring-zinc-900/10 focus:ring-2 focus:ring-crew-500 dark:bg-zinc-950 dark:text-zinc-100 dark:ring-white/10"
              />
            </div>
          )}

          {kind === "link" && (
            <div className="mt-6 max-w-xl">
              <label htmlFor="doc-url" className="text-sm font-semibold text-zinc-900 dark:text-white">Link to the document</label>
              <input
                id="doc-url"
                type="url"
                inputMode="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setDirty(true);
                }}
                placeholder="https://docs.google.com/…"
                className="mt-2 block h-12 w-full rounded-2xl border-0 bg-zinc-50 px-4 text-[15px] text-zinc-900 ring-1 ring-zinc-900/10 focus:ring-2 focus:ring-crew-500 dark:bg-zinc-950 dark:text-white dark:ring-white/10"
              />
              <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                For a Google Doc, Notion page or anything else on the web. People see the title in Docs and open the link from there. It must start with https://.
              </p>
            </div>
          )}
        </div>

        {/* Sharing */}
        <aside className="space-y-6 self-start rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-zinc-900/5 lg:sticky lg:top-6 dark:bg-zinc-900 dark:ring-white/[0.06]">
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">Who can see this</h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">People with any of these roles or departments can read it. Anyone who manages docs can always see it.</p>
          </div>
          <Chips label="Roles" options={roles} selected={shareRoles} onChange={(v) => { setShareRoles(v); setDirty(true); }} empty="This workspace has no roles yet." />
          <Chips label="Departments" options={departments} selected={shareDepts} onChange={(v) => { setShareDepts(v); setDirty(true); }} empty="No departments yet." />
          {!editing && folders.length > 0 && (
            <div>
              <label htmlFor="doc-folder" className="text-sm font-semibold text-zinc-900 dark:text-white">Folder</label>
              <select
                id="doc-folder"
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="mt-2 block h-11 w-full rounded-xl border-0 bg-zinc-50 px-3 text-sm text-zinc-900 ring-1 ring-zinc-900/10 focus:ring-2 focus:ring-crew-500 dark:bg-zinc-800 dark:text-white dark:ring-white/10"
              >
                <option value="">No folder</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          )}
          <p className="text-xs text-zinc-400">Tip: press Ctrl+S (or Cmd+S) to save.</p>
        </aside>
      </div>
    </div>
  );
}
