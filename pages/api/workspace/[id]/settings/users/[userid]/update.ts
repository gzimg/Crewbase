import prisma from "@/utils/database";
import { sessionRoute, fail, userIdParam } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { requireAdmin, findRole, isOwner, setOnlyRole } from "@/lib/workspace/admin";

/**
 * Move someone to a different role. Rewritten for Crewbase.
 * POST { role } → { success }
 * The role must belong to this workspace (Firefli accepted any role ID, from any workspace).
 * Only the owner can move people into or out of a role that has the Admin permission.
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      requireAdmin(access);
      const target = userIdParam(req.query.userid);
      const role = await findRole(workspaceId, req.body?.role);

      const current = await prisma.role.findMany({
        where: { workspaceGroupId: workspaceId, members: { some: { userid: target } } },
        select: { id: true, permissions: true },
      });
      if (!current.length) fail(404, "That person isn't in this workspace");

      const touchesAdmin = role.permissions.includes("admin") || current.some((r) => r.permissions.includes("admin"));
      if (touchesAdmin && !(await isOwner(workspaceId, userId)))
        fail(403, "Only the workspace owner can change who has the Admin permission");

      const before = await setOnlyRole(workspaceId, target, role.id, true);
      await audit(workspaceId, userId, "settings.users.update", `user:${target}`, { before: { roles: before }, after: { role: role.id }, userId: Number(target) });
      return res.status(200).json({ success: true });
    },
  },
  { rateLimit: { max: 60, windowMs: 60_000 } }
);
