import prisma from "@/utils/database";
import { sessionRoute } from "@/lib/sessions/route";
import { docsAccess, docWhere, plain } from "@/lib/docs/access";
import { kindOf, previewOf } from "@/lib/docs/content";

/**
 * The docs widget on the home page. Rewritten for Crewbase.
 * GET → { success, docs }   the 6 most recently updated docs you can see, without their full content
 */
export default sessionRoute({
  GET: async ({ res, workspaceId, access }) => {
    const docs = await docsAccess(access);
    const rows = await prisma.document.findMany({
      where: docWhere(workspaceId, docs),
      select: { id: true, name: true, content: true, updatedAt: true, owner: { select: { userid: true, username: true, picture: true } } },
      orderBy: { updatedAt: "desc" },
      take: 6,
    });
    const out = rows.map(({ content, ...r }) => ({ ...r, kind: kindOf(content), preview: previewOf(content, 100) }));
    return res.status(200).json({ success: true, docs: plain(out) });
  },
});
