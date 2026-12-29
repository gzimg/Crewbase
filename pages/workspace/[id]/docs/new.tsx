import type { pageWithLayout } from "@/layoutTypes";
import type { GetServerSideProps } from "next";
import Head from "next/head";
import Workspace from "@/layouts/workspace";
import prisma from "@/utils/database";
import { withPermissionCheckSsr } from "@/utils/permissionsManager";
import { docsPage } from "@/lib/docs/ssr";
import { plain } from "@/lib/docs/access";
import DocEditor from "@/components/docs/editor";

/** Write a new doc. Rewritten for Crewbase. Needs Create docs. */

type Option = { id: string; name: string };
type Props = { workspaceId: string; roles: Option[]; departments: Option[]; folders: Option[]; folderId: string | null; startAsLink: boolean };

export const getServerSideProps: GetServerSideProps = withPermissionCheckSsr(async (ctx) => {
  const who = await docsPage(ctx as any);
  if (!who) return { notFound: true };
  if (!who.docs.canCreate) return { redirect: { destination: `/workspace/${who.workspaceId}/docs`, permanent: false } };
  const ws = BigInt(who.workspaceId);
  const [roles, departments, folders] = await Promise.all([
    prisma.role.findMany({ where: { workspaceGroupId: ws }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.department.findMany({ where: { workspaceGroupId: ws }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.documentContainer.findMany({ where: { workspaceGroupId: ws }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const folder = String(ctx.query.folder || "");
  return {
    props: plain({
      workspaceId: String(who.workspaceId),
      roles,
      departments,
      folders,
      folderId: folders.some((f) => f.id === folder) ? folder : null,
      startAsLink: ctx.query.type === "link",
    }),
  };
});

const NewDoc: pageWithLayout<Props> = ({ workspaceId, roles, departments, folders, folderId, startAsLink }) => (
  <>
    <Head>
      <title>New doc - Docs</title>
    </Head>
    <DocEditor
      workspaceId={workspaceId}
      roles={roles}
      departments={departments}
      folders={folders}
      defaultFolderId={folderId}
      initial={startAsLink ? { name: "", kind: "link", content: { external: true, url: "" }, roles: [], departments: [] } : undefined}
    />
  </>
);

NewDoc.layout = Workspace;
export default NewDoc;
