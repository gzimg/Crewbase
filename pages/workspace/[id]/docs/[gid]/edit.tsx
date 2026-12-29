import type { pageWithLayout } from "@/layoutTypes";
import type { GetServerSideProps } from "next";
import Head from "next/head";
import Workspace from "@/layouts/workspace";
import prisma from "@/utils/database";
import { withPermissionCheckSsr } from "@/utils/permissionsManager";
import { docsPage } from "@/lib/docs/ssr";
import { plain } from "@/lib/docs/access";
import { kindOf } from "@/lib/docs/content";
import DocEditor, { type EditorDoc } from "@/components/docs/editor";

/** Edit a doc. Rewritten for Crewbase. Needs Edit docs. */

type Option = { id: string; name: string };
type Props = { workspaceId: string; doc: EditorDoc; roles: Option[]; departments: Option[] };

export const getServerSideProps: GetServerSideProps = withPermissionCheckSsr(async (ctx) => {
  const who = await docsPage(ctx as any);
  if (!who) return { notFound: true };
  const id = String(ctx.query.gid || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { notFound: true };
  if (!who.docs.canEdit) return { redirect: { destination: `/workspace/${who.workspaceId}/docs/${id}`, permanent: false } };
  const ws = BigInt(who.workspaceId);
  const [doc, roles, departments] = await Promise.all([
    prisma.document.findFirst({
      where: { id, workspaceGroupId: ws, requiresAcknowledgment: false },
      select: { id: true, name: true, content: true, roles: { select: { id: true } }, departments: { select: { id: true } } },
    }),
    prisma.role.findMany({ where: { workspaceGroupId: ws }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.department.findMany({ where: { workspaceGroupId: ws }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  if (!doc) return { notFound: true };
  // Very old docs stored HTML as text; open those as markdown, which shows their text safely
  return {
    props: plain({
      workspaceId: String(who.workspaceId),
      roles,
      departments,
      doc: {
        id: doc.id,
        name: doc.name,
        kind: kindOf(doc.content),
        content: doc.content,
        roles: doc.roles.map((r) => r.id),
        departments: doc.departments.map((d) => d.id),
      },
    }),
  };
});

const EditDoc: pageWithLayout<Props> = ({ workspaceId, doc, roles, departments }) => (
  <>
    <Head>
      <title>{`Editing ${doc.name} - Docs`}</title>
    </Head>
    <DocEditor workspaceId={workspaceId} initial={doc} roles={roles} departments={departments} />
  </>
);

EditDoc.layout = Workspace;
export default EditDoc;
