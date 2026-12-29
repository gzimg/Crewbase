import prisma from "@/utils/database";
import { sessionRoute, fail, textParam, uuidParam } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { docsAccess, cleanAudience, plain } from "@/lib/docs/access";
import { cleanContent, ContentError, kindOf } from "@/lib/docs/content";

/**
 * Save changes to a doc. Rewritten for Crewbase.
 * POST { name, kind, content, roles[], departments[] } → { success, document }
 * Needs Edit docs. Policies can't be edited here.
 */
export const config = { api: { bodyParser: { sizeLimit: "3mb" } } };

export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      const docId = uuidParam(req.query.docid, "doc");
      const docs = await docsAccess(access);
      if (!docs.canEdit) fail(403, "You don't have permission to edit docs");
      const before = await prisma.document.findFirst({
        where: { id: docId, workspaceGroupId: BigInt(workspaceId), requiresAcknowledgment: false },
        select: { id: true, name: true, content: true, roles: { select: { name: true } }, departments: { select: { name: true } } },
      });
      if (!before) fail(404, "Doc not found");

      const body = req.body || {};
      const name = textParam(body.name, "Title", 120).trim();
      if (!name) fail(400, "Give this doc a title");
      let content;
      try {
        content = cleanContent(body.kind, body.content);
      } catch (e) {
        if (e instanceof ContentError) fail(400, e.message);
        throw e;
      }
      const audience = await cleanAudience(workspaceId, body.roles, body.departments);

      const document = await prisma.document.update({
        where: { id: docId },
        data: {
          name,
          content: content as any,
          roles: { set: audience.roles.map((r) => ({ id: r.id })) },
          departments: { set: audience.departments.map((d) => ({ id: d.id })) },
        },
        select: { id: true, name: true, createdAt: true, updatedAt: true },
      });

      const changed: string[] = [];
      if (before!.name !== name) changed.push("title");
      if (JSON.stringify(before!.content) !== JSON.stringify(content)) changed.push(kindOf(before!.content) === kindOf(content) ? "content" : "type");
      const names = (xs: { name: string }[]) => xs.map((x) => x.name).sort().join(",");
      if (names(before!.roles) !== names(audience.roles) || names(before!.departments) !== names(audience.departments)) changed.push("sharing");
      await audit(workspaceId, userId, "document.update", `document:${docId}`, {
        id: docId,
        name,
        ...(before!.name !== name ? { previousName: before!.name } : {}),
        changed,
        roles: audience.roles.map((r) => r.name),
        departments: audience.departments.map((d) => d.name),
      });
      return res.status(200).json({ success: true, document: plain(document) });
    },
  },
  { rateLimit: { max: 40, windowMs: 60_000 } }
);
