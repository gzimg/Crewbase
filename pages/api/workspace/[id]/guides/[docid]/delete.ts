import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { docsAccess } from "@/lib/docs/access";
import { linkOf } from "@/lib/docs/content";

/**
 * Delete a doc. Rewritten for Crewbase.
 * POST → { success }
 * Needs Delete docs. Policies are deleted from the policies area instead.
 */
export default sessionRoute({
  POST: async ({ req, res, workspaceId, userId, access }) => {
    const docId = uuidParam(req.query.docid, "doc");
    const docs = await docsAccess(access);
    if (!docs.canDelete) fail(403, "You don't have permission to delete docs");
    const doc = await prisma.document.findFirst({
      where: { id: docId, workspaceGroupId: BigInt(workspaceId), requiresAcknowledgment: false },
      select: { id: true, name: true, content: true },
    });
    if (!doc) fail(404, "Doc not found");
    await prisma.document.delete({ where: { id: docId } });
    const url = linkOf(doc!.content);
    await audit(workspaceId, userId, "document.delete", `document:${docId}`, { id: docId, name: doc!.name, ...(url ? { url } : {}) });
    return res.status(200).json({ success: true });
  },
});
