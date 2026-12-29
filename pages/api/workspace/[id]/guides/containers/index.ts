import prisma from "@/utils/database";
import { sessionRoute, fail, textParam } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { docsAccess, docWhere, folderWhere, cleanAudience, plain } from "@/lib/docs/access";

/**
 * Doc folders. Rewritten for Crewbase.
 * GET → { success, containers }   folders you can see, listing only the docs inside that you can see
 * POST { name, description?, roles[], departments[] } → { success, container }   needs Create docs
 */
export const folderSelect = (workspaceId: number, docs: Awaited<ReturnType<typeof docsAccess>>) => ({
  id: true,
  name: true,
  description: true,
  createdAt: true,
  roles: { select: { id: true, name: true } },
  departments: { select: { id: true, name: true } },
  documents: { where: docWhere(workspaceId, docs), select: { id: true } },
});

export default sessionRoute(
  {
    GET: async ({ res, workspaceId, access }) => {
      const docs = await docsAccess(access);
      const containers = await prisma.documentContainer.findMany({
        where: folderWhere(workspaceId, docs),
        select: folderSelect(workspaceId, docs),
        orderBy: { createdAt: "asc" },
      });
      return res.status(200).json({ success: true, containers: plain(containers) });
    },
    POST: async ({ req, res, workspaceId, userId, access }) => {
      const docs = await docsAccess(access);
      if (!docs.canCreate) fail(403, "You don't have permission to create folders");
      const body = req.body || {};
      const name = textParam(body.name, "Folder name", 60).trim();
      if (!name) fail(400, "Give the folder a name");
      const description = textParam(body.description ?? "", "Description", 200, false).trim() || null;
      if ((await prisma.documentContainer.count({ where: { workspaceGroupId: BigInt(workspaceId) } })) >= 100) fail(400, "A workspace can have up to 100 folders");
      const audience = await cleanAudience(workspaceId, body.roles, body.departments);
      const container = await prisma.documentContainer.create({
        data: {
          workspaceGroupId: workspaceId,
          ownerId: userId,
          name,
          description,
          roles: { connect: audience.roles.map((r) => ({ id: r.id })) },
          departments: { connect: audience.departments.map((d) => ({ id: d.id })) },
        },
        select: folderSelect(workspaceId, docs),
      });
      await audit(workspaceId, userId, "container.create", `container:${container.id}`, { id: container.id, name });
      return res.status(200).json({ success: true, container: plain(container) });
    },
  },
  { rateLimit: { max: 20, windowMs: 60_000 } }
);
