import type { pageWithLayout } from "@/layoutTypes";
import type { GetServerSideProps } from "next";
import Head from "next/head";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import axios from "axios";
import moment from "moment";
import toast, { Toaster } from "react-hot-toast";
import { Dialog, Menu, Transition } from "@headlessui/react";
import {
  IconPlus,
  IconSearch,
  IconFileText,
  IconExternalLink,
  IconFolder,
  IconFolderPlus,
  IconStar,
  IconStarFilled,
  IconDotsVertical,
  IconPencil,
  IconTrash,
  IconCheck,
  IconBooks,
  IconChevronDown,
  IconX,
} from "@tabler/icons-react";
import Workspace from "@/layouts/workspace";
import prisma from "@/utils/database";
import { withPermissionCheckSsr } from "@/utils/permissionsManager";
import { docsPage } from "@/lib/docs/ssr";
import { docWhere, folderWhere, plain } from "@/lib/docs/access";
import { kindOf, previewOf, type DocKind } from "@/lib/docs/content";

/**
 * Docs: the team's guides, handbooks and links. Rewritten for Crewbase.
 * Folders group docs; a doc can sit in several folders, or none. Stars are kept in your browser.
 */

type Option = { id: string; name: string };
type DocCard = {
  id: string;
  name: string;
  kind: DocKind;
  preview: string;
  updatedAt: string;
  owner: { userid: string; username: string | null; picture: string | null } | null;
  shared: string[];
};
type Folder = { id: string; name: string; description: string | null; roles: Option[]; departments: Option[]; documents: { id: string }[] };
type Props = {
  docs: DocCard[];
  folders: Folder[];
  roles: Option[];
  departments: Option[];
  can: { create: boolean; edit: boolean; delete: boolean; manages: boolean };
};

export const getServerSideProps: GetServerSideProps = withPermissionCheckSsr(async (ctx) => {
  const who = await docsPage(ctx as any);
  if (!who) return { notFound: true };
  const { workspaceId, docs: access } = who;
  const ws = BigInt(workspaceId);
  const [rows, folders, roles, departments] = await Promise.all([
    prisma.document.findMany({
      where: docWhere(workspaceId, access),
      select: {
        id: true,
        name: true,
        content: true,
        updatedAt: true,
        owner: { select: { userid: true, username: true, picture: true } },
        roles: { select: { name: true } },
        departments: { select: { name: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.documentContainer.findMany({
      where: folderWhere(workspaceId, access),
      select: {
        id: true,
        name: true,
        description: true,
        roles: { select: { id: true, name: true } },
        departments: { select: { id: true, name: true } },
        documents: { where: docWhere(workspaceId, access), select: { id: true } },
      },
      orderBy: { name: "asc" },
    }),
    access.manages ? prisma.role.findMany({ where: { workspaceGroupId: ws }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
    access.manages ? prisma.department.findMany({ where: { workspaceGroupId: ws }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
  ]);
  const docs: DocCard[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    kind: kindOf(r.content),
    preview: previewOf(r.content, 140),
    updatedAt: r.updatedAt as any,
    owner: r.owner as any,
    shared: access.manages ? [...r.roles, ...r.departments].map((x) => x.name) : [],
  }));
  return {
    props: plain({
      docs,
      folders,
      roles,
      departments,
      can: { create: access.canCreate, edit: access.canEdit, delete: access.canDelete, manages: access.manages },
    }),
  };
});

const errorText = (e: any, fallback: string) => e?.response?.data?.error || fallback;

function ChipPicker({ label, options, selected, onChange }: { label: string; options: Option[]; selected: string[]; onChange: (v: string[]) => void }) {
  if (!options.length) return null;
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-zinc-900 dark:text-white">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => {
          const on = selected.includes(o.id);
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? selected.filter((x) => x !== o.id) : [...selected, o.id])}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ring-1 ${
                on ? "bg-crew-500 text-white ring-crew-500" : "bg-white text-zinc-700 ring-zinc-900/10 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-white/10 dark:hover:bg-zinc-700"
              }`}
            >
              {on && <IconCheck className="h-3.5 w-3.5" stroke={3} />}
              {o.name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <Transition show={open} as={Fragment}>
      <Dialog onClose={onClose} className="relative z-50">
        <div className="fixed inset-0 bg-black/40" aria-hidden="true" />
        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <Dialog.Panel className="w-full max-w-lg rounded-[24px] bg-white p-6 shadow-xl dark:bg-zinc-800">
              <div className="flex items-start justify-between gap-4">
                <Dialog.Title className="font-display text-xl font-bold text-zinc-900 dark:text-white">{title}</Dialog.Title>
                <button onClick={onClose} aria-label="Close" className="-m-1 flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-700">
                  <IconX className="h-4 w-4" />
                </button>
              </div>
              {children}
            </Dialog.Panel>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
}

const Docs: pageWithLayout<Props> = ({ docs: initialDocs, folders: initialFolders, roles, departments, can }) => {
  const router = useRouter();
  const ws = router.query.id as string;
  const [docs, setDocs] = useState(initialDocs);
  const [folders, setFolders] = useState(initialFolders);
  const [query, setQuery] = useState("");
  const view = (router.query.folder as string) || "all"; // "all" | "starred" | folder id
  const setView = (v: string) => router.replace({ pathname: router.pathname, query: { id: ws, ...(v === "all" ? {} : { folder: v }) } }, undefined, { shallow: true });

  // Stars live in this browser
  const starKey = `docs_starred_${ws}`;
  const [starred, setStarred] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      setStarred(new Set(JSON.parse(localStorage.getItem(starKey) || "[]")));
    } catch {}
  }, [starKey]);
  const toggleStar = (id: string) => {
    setStarred((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      try {
        localStorage.setItem(starKey, JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  const folder = folders.find((f) => f.id === view) || null;
  const shown = useMemo(() => {
    let list = docs;
    if (view === "starred") list = list.filter((d) => starred.has(d.id));
    else if (folder) {
      const ids = new Set(folder.documents.map((d) => d.id));
      list = list.filter((d) => ids.has(d.id));
    }
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((d) => d.name.toLowerCase().includes(q) || d.preview.toLowerCase().includes(q));
    return list;
  }, [docs, view, folder, starred, query]);

  /* ---------- folders ---------- */
  const [folderForm, setFolderForm] = useState<null | { id?: string; name: string; description: string; roles: string[]; departments: string[] }>(null);
  const [savingFolder, setSavingFolder] = useState(false);
  const [confirmFolder, setConfirmFolder] = useState<Folder | null>(null);
  const [confirmDoc, setConfirmDoc] = useState<DocCard | null>(null);

  const saveFolder = async () => {
    if (!folderForm) return;
    if (!folderForm.name.trim()) return toast.error("Give the folder a name");
    if (!folderForm.roles.length && !folderForm.departments.length) return toast.error("Choose at least one role or department");
    setSavingFolder(true);
    try {
      const body = { name: folderForm.name, description: folderForm.description, roles: folderForm.roles, departments: folderForm.departments };
      const r = folderForm.id
        ? await axios.put(`/api/workspace/${ws}/guides/containers/${folderForm.id}`, body)
        : await axios.post(`/api/workspace/${ws}/guides/containers`, body);
      const saved: Folder = r.data.container;
      setFolders((all) => (folderForm.id ? all.map((f) => (f.id === saved.id ? saved : f)) : [...all, saved].sort((a, b) => a.name.localeCompare(b.name))));
      if (!folderForm.id) setView(saved.id);
      setFolderForm(null);
      toast.success(folderForm.id ? "Folder saved" : "Folder created");
    } catch (e) {
      toast.error(errorText(e, "Couldn't save the folder"));
    } finally {
      setSavingFolder(false);
    }
  };
  const deleteFolder = async () => {
    const f = confirmFolder;
    if (!f) return;
    setConfirmFolder(null);
    try {
      await axios.delete(`/api/workspace/${ws}/guides/containers/${f.id}`);
      setFolders((all) => all.filter((x) => x.id !== f.id));
      if (view === f.id) setView("all");
      toast.success("Folder deleted. Its docs are still in All docs.");
    } catch (e) {
      toast.error(errorText(e, "Couldn't delete the folder"));
    }
  };
  const toggleInFolder = async (docId: string, f: Folder) => {
    const inside = f.documents.some((d) => d.id === docId);
    try {
      const r = await axios.put(`/api/workspace/${ws}/guides/containers/${f.id}`, { toggleDocument: { id: docId, action: inside ? "remove" : "add" } });
      setFolders((all) => all.map((x) => (x.id === f.id ? r.data.container : x)));
      toast.success(inside ? `Removed from ${f.name}` : `Added to ${f.name}`);
    } catch (e) {
      toast.error(errorText(e, "Couldn't change the folder"));
    }
  };
  const deleteDoc = async () => {
    const d = confirmDoc;
    if (!d) return;
    setConfirmDoc(null);
    try {
      await axios.post(`/api/workspace/${ws}/guides/${d.id}/delete`);
      setDocs((all) => all.filter((x) => x.id !== d.id));
      setFolders((all) => all.map((f) => ({ ...f, documents: f.documents.filter((x) => x.id !== d.id) })));
      toast.success("Doc deleted");
    } catch (e) {
      toast.error(errorText(e, "Couldn't delete the doc"));
    }
  };

  const navItem = (id: string, label: string, count: number, icon: React.ReactNode) => {
    const active = view === id;
    return (
      <button
        key={id}
        onClick={() => setView(id)}
        aria-current={active ? "page" : undefined}
        className={`flex w-auto shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full px-3.5 py-2 text-left text-sm font-medium transition-colors lg:w-full lg:rounded-xl ${
          active ? "bg-crew-500 text-white" : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
        }`}
      >
        {icon}
        <span className="min-w-0 truncate lg:flex-1">{label}</span>
        <span className={`text-xs tabular-nums ${active ? "text-white/80" : "text-zinc-400"}`}>{count}</span>
      </button>
    );
  };

  const newFolder = () => setFolderForm({ name: "", description: "", roles: [], departments: [] });
  const newDocHref = (link = false) => `/workspace/${ws}/docs/new?${new URLSearchParams({ ...(folder ? { folder: folder.id } : {}), ...(link ? { type: "link" } : {}) })}`;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6">
      <Head>
        <title>Docs</title>
      </Head>
      <Toaster position="bottom-center" />

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">Docs</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Guides, handbooks and links for your team.</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
            <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <label htmlFor="docs-search" className="sr-only">Search docs</label>
            <input
              id="docs-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search docs"
              className="h-11 w-full rounded-full border-0 bg-white pl-10 pr-4 text-sm text-zinc-900 ring-1 ring-zinc-900/10 placeholder:text-zinc-400 focus:ring-2 focus:ring-crew-500 dark:bg-zinc-900 dark:text-white dark:ring-white/10"
            />
          </div>
          {can.create && (
            <Menu as="div" className="relative">
              <Menu.Button className="inline-flex h-11 items-center gap-1.5 rounded-full bg-crew-500 pl-4 pr-3.5 text-sm font-semibold text-white hover:bg-crew-600">
                <IconPlus className="h-4 w-4" />
                New
                <IconChevronDown className="h-4 w-4 opacity-80" />
              </Menu.Button>
              <Transition as={Fragment} enter="transition duration-100" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100">
                <Menu.Items className="absolute right-0 z-30 mt-2 w-60 origin-top-right rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-zinc-900/10 focus:outline-none dark:bg-zinc-800 dark:ring-white/10">
                  {[
                    { label: "Written doc", hint: "Write it here", icon: IconFileText, href: newDocHref() },
                    { label: "Link to a doc", hint: "Google Docs, Notion and more", icon: IconExternalLink, href: newDocHref(true) },
                  ].map((o) => (
                    <Menu.Item key={o.label}>
                      {({ active }) => (
                        <Link href={o.href} className={`flex items-start gap-3 rounded-xl px-3 py-2.5 ${active ? "bg-zinc-100 dark:bg-zinc-700" : ""}`}>
                          <o.icon className="mt-0.5 h-5 w-5 text-crew-600 dark:text-crew-300" />
                          <span>
                            <span className="block text-sm font-semibold text-zinc-900 dark:text-white">{o.label}</span>
                            <span className="block text-xs text-zinc-500 dark:text-zinc-400">{o.hint}</span>
                          </span>
                        </Link>
                      )}
                    </Menu.Item>
                  ))}
                  <Menu.Item>
                    {({ active }) => (
                      <button onClick={newFolder} className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left ${active ? "bg-zinc-100 dark:bg-zinc-700" : ""}`}>
                        <IconFolderPlus className="mt-0.5 h-5 w-5 text-crew-600 dark:text-crew-300" />
                        <span>
                          <span className="block text-sm font-semibold text-zinc-900 dark:text-white">Folder</span>
                          <span className="block text-xs text-zinc-500 dark:text-zinc-400">Group docs together</span>
                        </span>
                      </button>
                    )}
                  </Menu.Item>
                </Menu.Items>
              </Transition>
            </Menu>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Folders */}
        <nav aria-label="Folders" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:block lg:space-y-1 lg:overflow-visible lg:px-0">
          {navItem("all", "All docs", docs.length, <IconBooks className="h-4 w-4 shrink-0" />)}
          {navItem("starred", "Starred", docs.filter((d) => starred.has(d.id)).length, <IconStar className="h-4 w-4 shrink-0" />)}
          {folders.length > 0 && <p className="hidden px-3.5 pb-1 pt-4 text-xs font-semibold text-zinc-500 lg:block dark:text-zinc-400">Folders</p>}
          {folders.map((f) => navItem(f.id, f.name, f.documents.length, <IconFolder className="h-4 w-4 shrink-0" />))}
          {can.create && (
            <button onClick={newFolder} className="flex shrink-0 items-center gap-2.5 rounded-full px-3.5 py-2 text-sm font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 lg:w-full lg:rounded-xl dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white">
              <IconFolderPlus className="h-4 w-4 shrink-0" />
              New folder
            </button>
          )}
        </nav>

        <section className="min-w-0">
          {folder && (
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-[22px] bg-white p-5 shadow-sm ring-1 ring-zinc-900/5 dark:bg-zinc-900 dark:ring-white/[0.06]">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 font-display text-xl font-bold text-zinc-900 dark:text-white">
                  <IconFolder className="h-5 w-5 text-crew-600 dark:text-crew-300" />
                  {folder.name}
                </h2>
                {folder.description && <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">{folder.description}</p>}
                {can.manages && (
                  <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Shared with {[...folder.roles, ...folder.departments].map((x) => x.name).join(", ") || "nobody"}</p>
                )}
              </div>
              <div className="flex gap-1">
                {can.edit && (
                  <button
                    onClick={() => setFolderForm({ id: folder.id, name: folder.name, description: folder.description || "", roles: folder.roles.map((r) => r.id), departments: folder.departments.map((d) => d.id) })}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <IconPencil className="h-4 w-4" />
                    Edit
                  </button>
                )}
                {can.delete && (
                  <button onClick={() => setConfirmFolder(folder)} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40">
                    <IconTrash className="h-4 w-4" />
                    Delete
                  </button>
                )}
              </div>
            </div>
          )}

          {shown.length === 0 ? (
            <div className="rounded-[22px] border border-dashed border-zinc-300 px-6 py-16 text-center dark:border-zinc-700">
              <IconFileText className="mx-auto h-8 w-8 text-zinc-400" />
              <p className="mt-3 font-semibold text-zinc-900 dark:text-white">
                {query ? "No docs match your search" : view === "starred" ? "No starred docs yet" : folder ? "This folder is empty" : "No docs yet"}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
                {query
                  ? "Try a different word."
                  : view === "starred"
                  ? "Star a doc to keep it here."
                  : folder
                  ? can.edit
                    ? "Add docs with the ⋮ menu on any doc."
                    : "Docs added to this folder will show up here."
                  : can.create
                  ? "Write your first guide, or link one you already have."
                  : "Docs shared with you will show up here."}
              </p>
              {!query && can.create && view !== "starred" && (
                <Link href={newDocHref()} className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-crew-500 px-5 text-sm font-semibold text-white hover:bg-crew-600">
                  <IconPlus className="h-4 w-4" />
                  Write a doc
                </Link>
              )}
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {shown.map((d) => {
                const isStarred = starred.has(d.id);
                return (
                  <li key={d.id} className="group relative flex flex-col rounded-[22px] bg-white p-5 shadow-sm ring-1 ring-zinc-900/5 transition hover:ring-crew-500/40 dark:bg-zinc-900 dark:ring-white/[0.06] dark:hover:ring-crew-500/40">
                    <div className="flex items-start gap-3">
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${d.kind === "link" ? "bg-sky-500/10 text-sky-600 dark:text-sky-300" : "bg-crew-500/10 text-crew-600 dark:text-crew-300"}`}>
                        {d.kind === "link" ? <IconExternalLink className="h-5 w-5" /> : <IconFileText className="h-5 w-5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <Link href={`/workspace/${ws}/docs/${d.id}`} className="line-clamp-2 font-semibold text-zinc-900 after:absolute after:inset-0 after:rounded-[22px] dark:text-white">
                          {d.name}
                        </Link>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{d.kind === "link" ? "Link" : "Doc"}</p>
                      </div>
                      <div className="relative z-10 -mr-2 -mt-1 flex">
                        <button
                          onClick={() => toggleStar(d.id)}
                          aria-label={isStarred ? `Unstar ${d.name}` : `Star ${d.name}`}
                          aria-pressed={isStarred}
                          className={`flex h-9 w-9 items-center justify-center rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 ${isStarred ? "text-amber-500" : "text-zinc-400"}`}
                        >
                          {isStarred ? <IconStarFilled className="h-[18px] w-[18px]" /> : <IconStar className="h-[18px] w-[18px]" />}
                        </button>
                        {(can.edit || can.delete) && (
                          <Menu as="div" className="relative">
                            <Menu.Button aria-label={`More for ${d.name}`} className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white">
                              <IconDotsVertical className="h-[18px] w-[18px]" />
                            </Menu.Button>
                            <Transition as={Fragment} enter="transition duration-100" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100">
                              <Menu.Items className="absolute right-0 z-30 mt-1 w-56 origin-top-right rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-zinc-900/10 focus:outline-none dark:bg-zinc-800 dark:ring-white/10">
                                {can.edit && (
                                  <Menu.Item>
                                    {({ active }) => (
                                      <Link href={`/workspace/${ws}/docs/${d.id}/edit`} className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-zinc-800 dark:text-zinc-100 ${active ? "bg-zinc-100 dark:bg-zinc-700" : ""}`}>
                                        <IconPencil className="h-4 w-4" />
                                        Edit
                                      </Link>
                                    )}
                                  </Menu.Item>
                                )}
                                {can.edit && folders.length > 0 && (
                                  <>
                                    <p className="px-3 pb-1 pt-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">Folders</p>
                                    {folders.map((f) => {
                                      const inside = f.documents.some((x) => x.id === d.id);
                                      return (
                                        <Menu.Item key={f.id}>
                                          {({ active }) => (
                                            <button onClick={() => toggleInFolder(d.id, f)} className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-zinc-800 dark:text-zinc-100 ${active ? "bg-zinc-100 dark:bg-zinc-700" : ""}`}>
                                              <span className={`flex h-4 w-4 items-center justify-center rounded border ${inside ? "border-crew-500 bg-crew-500 text-white" : "border-zinc-300 dark:border-zinc-600"}`}>
                                                {inside && <IconCheck className="h-3 w-3" stroke={3} />}
                                              </span>
                                              <span className="truncate">{f.name}</span>
                                            </button>
                                          )}
                                        </Menu.Item>
                                      );
                                    })}
                                  </>
                                )}
                                {can.delete && (
                                  <Menu.Item>
                                    {({ active }) => (
                                      <button onClick={() => setConfirmDoc(d)} className={`mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-red-600 dark:text-red-400 ${active ? "bg-red-50 dark:bg-red-950/40" : ""}`}>
                                        <IconTrash className="h-4 w-4" />
                                        Delete
                                      </button>
                                    )}
                                  </Menu.Item>
                                )}
                              </Menu.Items>
                            </Transition>
                          </Menu>
                        )}
                      </div>
                    </div>
                    {d.preview && d.kind !== "link" && <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{d.preview}</p>}
                    {d.kind === "link" && <p className="mt-3 truncate text-sm text-zinc-500 dark:text-zinc-400">{d.preview.replace(/^https:\/\//, "")}</p>}
                    <div className="mt-auto flex items-center gap-2 pt-4 text-xs text-zinc-500 dark:text-zinc-400">
                      {d.owner?.picture ? <img src={d.owner.picture.replace("[id]", ws)} alt="" className="h-5 w-5 rounded-full bg-zinc-200 dark:bg-zinc-700" /> : null}
                      <span className="truncate">{d.owner?.username || "Unknown"}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0" title={moment(d.updatedAt).format("LLLL")}>{moment(d.updatedAt).fromNow()}</span>
                    </div>
                    {can.manages && d.shared.length > 0 && (
                      <p className="mt-2 truncate text-xs text-zinc-400" title={`Shared with ${d.shared.join(", ")}`}>Shared with {d.shared.join(", ")}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* New or edit folder */}
      <Modal open={!!folderForm} onClose={() => !savingFolder && setFolderForm(null)} title={folderForm?.id ? "Edit folder" : "New folder"}>
        {folderForm && (
          <form
            className="mt-5 space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              saveFolder();
            }}
          >
            <div>
              <label htmlFor="folder-name" className="text-sm font-semibold text-zinc-900 dark:text-white">Name</label>
              <input id="folder-name" autoFocus maxLength={60} value={folderForm.name} onChange={(e) => setFolderForm({ ...folderForm, name: e.target.value })} placeholder="e.g. Moderator handbook" className="mt-2 block h-11 w-full rounded-xl border-0 bg-zinc-50 px-3 text-sm text-zinc-900 ring-1 ring-zinc-900/10 focus:ring-2 focus:ring-crew-500 dark:bg-zinc-900 dark:text-white dark:ring-white/10" />
            </div>
            <div>
              <label htmlFor="folder-desc" className="text-sm font-semibold text-zinc-900 dark:text-white">Description <span className="font-normal text-zinc-500">(optional)</span></label>
              <input id="folder-desc" maxLength={200} value={folderForm.description} onChange={(e) => setFolderForm({ ...folderForm, description: e.target.value })} className="mt-2 block h-11 w-full rounded-xl border-0 bg-zinc-50 px-3 text-sm text-zinc-900 ring-1 ring-zinc-900/10 focus:ring-2 focus:ring-crew-500 dark:bg-zinc-900 dark:text-white dark:ring-white/10" />
            </div>
            <div className="space-y-4">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Who can see this folder? Each doc inside still has its own sharing.</p>
              <ChipPicker label="Roles" options={roles} selected={folderForm.roles} onChange={(v) => setFolderForm({ ...folderForm, roles: v })} />
              <ChipPicker label="Departments" options={departments} selected={folderForm.departments} onChange={(v) => setFolderForm({ ...folderForm, departments: v })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setFolderForm(null)} className="rounded-full px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-700">Cancel</button>
              <button type="submit" disabled={savingFolder} className="rounded-full bg-crew-500 px-5 py-2 text-sm font-semibold text-white hover:bg-crew-600 disabled:opacity-60">
                {folderForm.id ? "Save folder" : "Create folder"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!confirmFolder} onClose={() => setConfirmFolder(null)} title={`Delete “${confirmFolder?.name || ""}”?`}>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">The folder is removed. The docs inside aren’t deleted; they stay in All docs.</p>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={() => setConfirmFolder(null)} className="rounded-full px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-700">Cancel</button>
          <button onClick={deleteFolder} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">Delete folder</button>
        </div>
      </Modal>

      <Modal open={!!confirmDoc} onClose={() => setConfirmDoc(null)} title={`Delete “${confirmDoc?.name || ""}”?`}>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">It’s removed for everyone, and it can’t be brought back.</p>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={() => setConfirmDoc(null)} className="rounded-full px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-700">Cancel</button>
          <button onClick={deleteDoc} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">Delete doc</button>
        </div>
      </Modal>
    </div>
  );
};

Docs.layout = Workspace;
export default Docs;
