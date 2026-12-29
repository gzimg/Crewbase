import type { pageWithLayout } from "@/layoutTypes";
import type { GetServerSideProps } from "next";
import Head from "next/head";
import Link from "next/link";
import { Fragment, useState } from "react";
import { useRouter } from "next/router";
import axios from "axios";
import moment from "moment";
import toast, { Toaster } from "react-hot-toast";
import { Dialog, Transition } from "@headlessui/react";
import { IconArrowLeft, IconPencil, IconTrash, IconLink, IconExternalLink, IconFolder, IconUsers, IconClock } from "@tabler/icons-react";
import Workspace from "@/layouts/workspace";
import prisma from "@/utils/database";
import { withPermissionCheckSsr } from "@/utils/permissionsManager";
import { docsPage } from "@/lib/docs/ssr";
import { docWhere, folderWhere, plain } from "@/lib/docs/access";
import { kindOf, linkOf, readingMinutes, type DocKind } from "@/lib/docs/content";
import DocContent, { outlineOf } from "@/components/docs/render";

/** One doc. Rewritten for Crewbase. */

type Props = {
  doc: {
    id: string;
    name: string;
    kind: DocKind;
    content: unknown;
    createdAt: string;
    updatedAt: string;
    owner: { userid: string; username: string | null; picture: string | null } | null;
    roles: { id: string; name: string }[];
    departments: { id: string; name: string }[];
    folders: { id: string; name: string }[];
  };
  canEdit: boolean;
  canDelete: boolean;
  manages: boolean;
};

export const getServerSideProps: GetServerSideProps = withPermissionCheckSsr(async (ctx) => {
  const who = await docsPage(ctx as any);
  if (!who) return { notFound: true };
  const id = String(ctx.query.gid || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { notFound: true };
  const row = await prisma.document.findFirst({
    where: docWhere(who.workspaceId, who.docs, { id }),
    select: {
      id: true,
      name: true,
      content: true,
      createdAt: true,
      updatedAt: true,
      owner: { select: { userid: true, username: true, picture: true } },
      roles: { select: { id: true, name: true } },
      departments: { select: { id: true, name: true } },
      containers: { where: folderWhere(who.workspaceId, who.docs), select: { id: true, name: true } },
    },
  });
  if (!row) return { notFound: true };
  const { containers, ...rest } = row;
  return {
    props: {
      doc: plain({ ...rest, kind: kindOf(row.content), folders: containers }),
      canEdit: who.docs.canEdit,
      canDelete: who.docs.canDelete,
      manages: who.docs.manages,
    },
  };
});

const DocPage: pageWithLayout<Props> = ({ doc, canEdit, canDelete, manages }) => {
  const router = useRouter();
  const ws = router.query.id as string;
  const [confirm, setConfirm] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const url = linkOf(doc.content);
  const outline = doc.kind === "written" ? outlineOf(doc.content) : [];
  const host = url ? (() => { try { return new URL(url).host; } catch { return url; } })() : "";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href.split("#")[0]);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy the link");
    }
  };
  const remove = async () => {
    setLeaving(true);
    try {
      await axios.post(`/api/workspace/${ws}/guides/${doc.id}/delete`);
      toast.success("Doc deleted");
      router.push(`/workspace/${ws}/docs`);
    } catch (e: any) {
      setLeaving(false);
      setConfirm(false);
      toast.error(e?.response?.data?.error || "Couldn't delete this doc");
    }
  };

  const edited = moment(doc.updatedAt).diff(moment(doc.createdAt), "minutes") > 1;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6">
      <Head>
        <title>{`${doc.name} - Docs`}</title>
      </Head>
      <Toaster position="bottom-center" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/workspace/${ws}/docs`} className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white">
          <IconArrowLeft className="h-4 w-4" />
          All docs
        </Link>
        <div className="flex items-center gap-1.5">
          <button onClick={copyLink} className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800">
            <IconLink className="h-4 w-4" />
            <span className="hidden sm:inline">Copy link</span>
          </button>
          {canDelete && (
            <button onClick={() => setConfirm(true)} className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40">
              <IconTrash className="h-4 w-4" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}
          {canEdit && (
            <Link href={`/workspace/${ws}/docs/${doc.id}/edit`} className="inline-flex h-10 items-center gap-2 rounded-full bg-crew-500 px-5 text-sm font-semibold text-white hover:bg-crew-600">
              <IconPencil className="h-4 w-4" />
              Edit
            </Link>
          )}
        </div>
      </div>

      <div className={`mt-6 grid gap-8 ${outline.length >= 3 ? "xl:grid-cols-[minmax(0,1fr)_240px]" : ""}`}>
        <article className="min-w-0 rounded-[24px] bg-white px-5 py-8 shadow-sm ring-1 ring-zinc-900/5 sm:px-12 sm:py-10 dark:bg-zinc-900 dark:ring-white/[0.06]">
          {doc.folders.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {doc.folders.map((f) => (
                <Link key={f.id} href={`/workspace/${ws}/docs?folder=${f.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700">
                  <IconFolder className="h-3.5 w-3.5" />
                  {f.name}
                </Link>
              ))}
            </div>
          )}
          <h1 className="font-display text-[34px] font-extrabold leading-tight tracking-tight text-zinc-950 sm:text-[44px] dark:text-white">{doc.name}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-zinc-500 dark:text-zinc-400">
            {doc.owner && (
              <span className="inline-flex items-center gap-2">
                {doc.owner.picture ? <img src={doc.owner.picture.replace("[id]", ws)} alt="" className="h-6 w-6 rounded-full bg-zinc-200 dark:bg-zinc-700" /> : null}
                {doc.owner.username || "Unknown"}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5" title={moment(doc.updatedAt).format("LLLL")}>
              <IconClock className="h-4 w-4" />
              {edited ? `Updated ${moment(doc.updatedAt).fromNow()}` : `Written ${moment(doc.createdAt).fromNow()}`}
            </span>
            {doc.kind !== "link" && <span>{readingMinutes(doc.content)} min read</span>}
          </div>
          {manages && (
            <p className="mt-3 inline-flex flex-wrap items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
              <IconUsers className="h-4 w-4" />
              Shared with {[...doc.roles, ...doc.departments].map((x) => x.name).join(", ") || "nobody yet"}
            </p>
          )}

          <div className="mt-8 border-t border-zinc-900/[0.06] pt-8 dark:border-white/[0.06]">
            {doc.kind === "link" && url ? (
              <div className="flex flex-col items-start gap-4 rounded-[20px] bg-zinc-50 p-6 sm:flex-row sm:items-center dark:bg-zinc-800/60">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-crew-500/15 text-crew-600 dark:text-crew-300">
                  <IconExternalLink className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-zinc-900 dark:text-white">This doc lives on {host}</p>
                  <p className="mt-0.5 truncate text-sm text-zinc-500 dark:text-zinc-400">{url}</p>
                </div>
                <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex h-11 items-center gap-2 rounded-full bg-crew-500 px-5 text-sm font-semibold text-white hover:bg-crew-600">
                  Open doc
                  <IconExternalLink className="h-4 w-4" />
                </a>
              </div>
            ) : (
              <DocContent content={doc.content} />
            )}
          </div>
        </article>

        {outline.length >= 3 && (
          <nav aria-label="On this page" className="hidden self-start xl:sticky xl:top-6 xl:block">
            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">On this page</p>
            <ul className="mt-3 space-y-1 border-l border-zinc-900/10 dark:border-white/10">
              {outline.map((h) => (
                <li key={h.id}>
                  <a href={`#${h.id}`} className={`-ml-px block border-l border-transparent py-1 text-sm text-zinc-600 hover:border-crew-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white ${h.level >= 3 ? "pl-6" : "pl-4"}`}>
                    {h.text}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>

      <Transition show={confirm} as={Fragment}>
        <Dialog onClose={() => !leaving && setConfirm(false)} className="relative z-50">
          <div className="fixed inset-0 bg-black/40" aria-hidden="true" />
          <div className="fixed inset-0 flex items-center justify-center p-4">
            <Dialog.Panel className="w-full max-w-sm rounded-[22px] bg-white p-6 shadow-xl dark:bg-zinc-800">
              <Dialog.Title className="text-lg font-semibold text-zinc-900 dark:text-white">Delete “{doc.name}”?</Dialog.Title>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">It’s removed for everyone, and it can’t be brought back.</p>
              <div className="mt-6 flex justify-end gap-2">
                <button onClick={() => setConfirm(false)} disabled={leaving} className="rounded-full px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-700">Cancel</button>
                <button onClick={remove} disabled={leaving} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">Delete doc</button>
              </div>
            </Dialog.Panel>
          </div>
        </Dialog>
      </Transition>
    </div>
  );
};

DocPage.layout = Workspace;
export default DocPage;
