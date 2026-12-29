import prisma from "@/utils/database";
import { sessionRoute, fail, textParam } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { docsAccess, cleanAudience, plain } from "@/lib/docs/access";
import { cleanContent, ContentError } from "@/lib/docs/content";

/**
 * Create a doc. Rewritten for Crewbase.
 * POST { name, kind: "written" | "markdown" | "link", content, roles[], departments[], folderId? } → { success, document }
 * Needs Create docs.
 */
export const config = { api: { bodyParser: { sizeLimit: "3mb" } } };

export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      const docs = await docsAccess(access);
      if (!docs.canCreate) fail(403, "You don't have permission to create docs");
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
      let folder: { id: string } | null = null;
      if (body.folderId) {
        folder = await prisma.documentContainer.findFirst({ where: { id: String(body.folderId), workspaceGroupId: BigInt(workspaceId) }, select: { id: true } });
        if (!folder) fail(404, "That folder no longer exists");
      }

      const document = await prisma.document.create({
        data: {
          workspaceGroupId: workspaceId,
          ownerId: userId,
          name,
          content: content as any,
          roles: { connect: audience.roles.map((r) => ({ id: r.id })) },
          departments: { connect: audience.departments.map((d) => ({ id: d.id })) },
          ...(folder ? { containers: { connect: { id: folder.id } } } : {}),
        },
        select: { id: true, name: true, createdAt: true, updatedAt: true },
      });
      await audit(workspaceId, userId, "document.create", `document:${document.id}`, {
        id: document.id,
        name,
        kind: body.kind,
        roles: audience.roles.map((r) => r.name),
        departments: audience.departments.map((d) => d.name),
      });
      return res.status(200).json({ success: true, document: plain(document) });
    },
  },
  { rateLimit: { max: 20, windowMs: 60_000, message: "You're creating docs too quickly. Wait a moment and try again." } }
);
