import type { GetServerSidePropsContext } from "next";
import { getWorkspaceAccess } from "@/lib/sessions/access";
import { docsAccess, type DocsAccess } from "@/lib/docs/access";

/** Who's looking, for the Docs pages. Returns null if they aren't a member (the page then 404s). */
export async function docsPage(ctx: GetServerSidePropsContext): Promise<{ workspaceId: number; userId: bigint; docs: DocsAccess } | null> {
  const workspaceId = Number.parseInt(String(ctx.query.id), 10);
  const uid = (ctx.req as any).session?.userid;
  if (!Number.isFinite(workspaceId) || !uid) return null;
  const access = await getWorkspaceAccess(uid, workspaceId);
  if (!access.isMember) return null;
  return { workspaceId, userId: BigInt(uid), docs: await docsAccess(access) };
}
