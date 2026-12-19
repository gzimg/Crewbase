import prisma from "@/utils/database";
import { sessionRoute, fail } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { requireAdmin, findRole, isOwner } from "@/lib/workspace/admin";
import { invalidatePermissionsCache } from "@/utils/permissionsManager";

/**
 * Delete a role. Rewritten for Crewbase.
 * POST { moveTo? } → { success, movedTo, moved }
 * Everyone in the role moves to another role (the one you pick, or the non-Admin role
 * with the fewest permissions) in one step, so nobody is left without a role halfway through.
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      requireAdmin(access);
      const role = await findRole(workspaceId, req.query.roleid);
      if (role.permissions.includes("admin") && !(await isOwner(workspaceId, userId)))
        fail(403, "Only the workspace owner can delete a role with the Admin permission");

      const others = await prisma.role.findMany({ where: { workspaceGroupId: workspaceId, id: { not: role.id } } });
      if (!others.length) fail(400, "A workspace needs at least one role. Make another role before deleting this one.");

      const owners = await prisma.workspaceMember.count({
        where: { workspaceGroupId: workspaceId, isAdmin: true, user: { roles: { some: { id: role.id } } } },
      });
      if (owners) fail(403, "The workspace owner is in this role. Move them to another role first.");

      // Never move people into an Admin role by default
      const safe = others.filter((r) => !r.permissions.includes("admin")).sort((a, b) => a.permissions.length - b.permissions.length);
      let fallback = safe[0];
      if (req.body?.moveTo) {
        fallback = others.find((r) => r.id === req.body.moveTo) || fail(400, "Pick a role in this workspace to move people to");
        if (fallback.permissions.includes("admin") && !(await isOwner(workspaceId, userId)))
          fail(403, "Only the workspace owner can move people into a role with the Admin permission");
      }
      if (!fallback) fail(400, "Every other role has the Admin permission. Make a normal role first so people in this one have somewhere to go.");

      const members = await prisma.user.findMany({ where: { roles: { some: { id: role.id } } }, select: { userid: true } });
      await prisma.$transaction([
        ...members.map((m) =>
          prisma.user.update({
            where: { userid: m.userid },
            data: { roles: { disconnect: { id: role.id }, connect: { id: fallback.id } } },
          })
        ),
        prisma.roleMember.createMany({
          data: members.map((m) => ({ roleId: fallback.id, userId: m.userid, manuallyAdded: false })),
          skipDuplicates: true,
        }),
        prisma.role.delete({ where: { id: role.id } }),
      ]);
      invalidatePermissionsCache(undefined, workspaceId);
      await audit(workspaceId, userId, "settings.roles.delete", `role:${role.name}`, { id: role.id, name: role.name, movedTo: fallback.id, moved: members.length });
      return res.status(200).json({ success: true, movedTo: fallback.id, moved: members.length });
    },
  },
  { rateLimit: { max: 30, windowMs: 60_000 } }
);
