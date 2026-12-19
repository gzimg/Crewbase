import prisma from "@/utils/database";
import { sessionRoute, fail, userIdParam } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { requireAdmin, isOwner } from "@/lib/workspace/admin";
import { invalidatePermissionsCache } from "@/utils/permissionsManager";

/**
 * Remove someone from the workspace. Rewritten for Crewbase.
 * DELETE → { success }
 * Takes away every role they have here (Firefli only removed the first one, so people
 * with two roles kept access). You can't remove yourself or the owner, and only the
 * owner can remove someone with the Admin permission.
 */
export default sessionRoute(
  {
    DELETE: async ({ req, res, workspaceId, userId, access }) => {
      requireAdmin(access);
      const target = userIdParam(req.query.userid);
      if (target === userId) fail(400, "You can't remove yourself");

      const roles = await prisma.role.findMany({
        where: { workspaceGroupId: workspaceId, members: { some: { userid: target } } },
        select: { id: true, permissions: true },
      });
      const membership = await prisma.workspaceMember.findUnique({
        where: { workspaceGroupId_userId: { workspaceGroupId: workspaceId, userId: target } },
      });
      if (!roles.length && !membership) fail(404, "That person isn't in this workspace");
      if (membership?.isAdmin) fail(403, "You can't remove the workspace owner");
      if (roles.some((r) => r.permissions.includes("admin")) && !(await isOwner(workspaceId, userId)))
        fail(403, "Only the workspace owner can remove someone with the Admin permission");

      const roleIds = roles.map((r) => r.id);
      await prisma.$transaction([
        prisma.user.update({ where: { userid: target }, data: { roles: { disconnect: roleIds.map((id) => ({ id })) } } }),
        prisma.roleMember.deleteMany({ where: { userId: target, roleId: { in: roleIds } } }),
        prisma.departmentMember.deleteMany({ where: { userId: target, workspaceGroupId: workspaceId } }),
        prisma.workspaceMember.deleteMany({ where: { userId: target, workspaceGroupId: workspaceId } }),
        prisma.rank.deleteMany({ where: { userId: target, workspaceGroupId: workspaceId } }),
      ]);
      invalidatePermissionsCache(target, workspaceId);
      await audit(workspaceId, userId, "settings.users.remove", `user:${target}`, { userId: Number(target), roles: roleIds });
      return res.status(200).json({ success: true });
    },
  },
  { rateLimit: { max: 60, windowMs: 60_000 } }
);
