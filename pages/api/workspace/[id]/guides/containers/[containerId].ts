import prisma from "@/utils/database";
import { sessionRoute, fail, textParam, uuidParam } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { docsAccess, folderWhere, cleanAudience, plain } from "@/lib/docs/access";
import { folderSelect } from "./index";

/**
 * One doc folder. Rewritten for Crewbase.
 * GET → { success, container }
 * PUT { name?, description?, roles?, departments? } or { toggleDocument: { id, action: "add" | "remove" } } → { success, container }   needs Edit docs
 * DELETE → { success }   needs Delete docs. The docs inside are kept.
 */
export default sessionRoute(
  {
    GET: async ({ req, res, workspaceId, access }) => {
      const id = uuidParam(req.query.containerId, "folder");
      const docs = await docsAccess(access);
      const container = await prisma.documentContainer.findFirst({ where: folderWhere(workspaceId, docs, { id }), select: folderSelect(workspaceId, docs) });
      if (!container) fail(404, "Folder not found");
      return res.status(200).json({ success: true, container: plain(container) });
    },

    PUT: async ({ req, res, workspaceId, userId, access }) => {
      const id = uuidParam(req.query.containerId, "folder");
      const docs = await docsAccess(access);
      if (!docs.canEdit) fail(403, "You don't have permission to change folders");
      const existing = await prisma.documentContainer.findFirst({ where: { id, workspaceGroupId: BigInt(workspaceId) }, select: { id: true, name: true } });
      if (!existing) fail(404, "Folder not found");
      const body = req.body || {};

      // Put a doc in, or take it out
      if (body.toggleDocument) {
        const docId = uuidParam(body.toggleDocument.id, "doc");
        const action = body.toggleDocument.action;
        if (action !== "add" && action !== "remove") fail(400, "Choose whether to add or remove the doc");
        const doc = await prisma.document.findFirst({ where: { id: docId, workspaceGroupId: BigInt(workspaceId), requiresAcknowledgment: false }, select: { id: true, name: true } });
        if (!doc) fail(404, "Doc not found");
        const container = await prisma.documentContainer.update({
          where: { id },
          data: { documents: action === "add" ? { connect: { id: docId } } : { disconnect: { id: docId } } },
          select: folderSelect(workspaceId, docs),
        });
        return res.status(200).json({ success: true, container: plain(container) });
      }

      const data: Record<string, unknown> = {};
      if (body.name !== undefined) {
        const name = textParam(body.name, "Folder name", 60).trim();
        if (!name) fail(400, "Give the folder a name");
        data.name = name;
      }
      if (body.description !== undefined) data.description = textParam(body.description ?? "", "Description", 200, false).trim() || null;
      if (body.roles !== undefined || body.departments !== undefined) {
        const audience = await cleanAudience(workspaceId, body.roles, body.departments);
        data.roles = { set: audience.roles.map((r) => ({ id: r.id })) };
        data.departments = { set: audience.departments.map((d) => ({ id: d.id })) };
      }
      if (!Object.keys(data).length) fail(400, "Nothing to change");
      const container = await prisma.documentContainer.update({ where: { id }, data, select: folderSelect(workspaceId, docs) });
      await audit(workspaceId, userId, "container.update", `container:${id}`, { id, name: container.name, ...(container.name !== existing!.name ? { previousName: existing!.name } : {}) });
      return res.status(200).json({ success: true, container: plain(container) });
    },

    DELETE: async ({ req, res, workspaceId, userId, access }) => {
      const id = uuidParam(req.query.containerId, "folder");
      const docs = await docsAccess(access);
      if (!docs.canDelete) fail(403, "You don't have permission to delete folders");
      const existing = await prisma.documentContainer.findFirst({ where: { id, workspaceGroupId: BigInt(workspaceId) }, select: { id: true, name: true } });
      if (!existing) fail(404, "Folder not found");
      await prisma.documentContainer.delete({ where: { id } });
      await audit(workspaceId, userId, "container.delete", `container:${id}`, { id, name: existing!.name });
      return res.status(200).json({ success: true });
    },
  },
  { rateLimit: { max: 60, windowMs: 60_000 } }
);
