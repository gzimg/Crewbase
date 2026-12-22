import prisma from "@/utils/database";
import { sessionRoute, fail } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { requireAdmin, findRole, isOwner, setOnlyRole } from "@/lib/workspace/admin";
import { invalidatePermissionsCache } from "@/utils/permissionsManager";

/**
 * Change many people at once. New in Crewbase.
 * POST { action: "move", role, userIds } | { action: "remove", userIds } → { success, done, skipped }
 *
 * The same rules as changing one person apply to each: you can't include yourself
 * or the owner, and only the owner can move people into or out of an Admin role.
 * People who can't be changed are skipped and listed with the reason.
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      requireAdmin(access);
      const { action, userIds } = req.body || {};
      if (action !== "move" && action !== "remove") fail(400, "Pick move or remove");
      if (!Array.isArray(userIds) || !userIds.length) fail(400, "Select at least one person");
      if (userIds.length > 100) fail(400, "You can change up to 100 people at a time");
      if (userIds.some((u: unknown) => !/^\d{1,19}$/.test(String(u)))) fail(400, "One of the people isn't valid");

      const owner = await isOwner(workspaceId, userId);
      const role = action === "move" ? await findRole(workspaceId, req.body.role) : null;
      if (role?.permissions.includes("admin") && !owner) fail(403, "Only the workspace owner can move people into a role with the Admin permission");

      const ids: bigint[] = Array.from(new Set<bigint>((userIds as unknown[]).map((u) => BigInt(String(u)))));
      const people = await prisma.user.findMany({
        where: { userid: { in: ids } },
        select: {
          userid: true,
          username: true,
          roles: { where: { workspaceGroupId: workspaceId }, select: { id: true, permissions: true } },
          workspaceMemberships: { where: { workspaceGroupId: workspaceId }, select: { isAdmin: true } },
        },
      });
      const byId = new Map(people.map((p) => [p.userid, p]));

      const done: string[] = [];
      const skipped: { userId: string; username: string | null; reason: string }[] = [];
      for (const id of ids) {
        const p = byId.get(id);
        const name = p?.username ?? null;
        if (!p || !p.roles.length) { skipped.push({ userId: String(id), username: name, reason: "Not in this workspace" }); continue; }
        if (id === userId) { skipped.push({ userId: String(id), username: name, reason: "That's you" }); continue; }
        if (p.workspaceMemberships[0]?.isAdmin) { skipped.push({ userId: String(id), username: name, reason: "Workspace owner" }); continue; }
        if (!owner && p.roles.some((r) => r.permissions.includes("admin"))) { skipped.push({ userId: String(id), username: name, reason: "Has the Admin permission (owner only)" }); continue; }

        if (action === "move") {
          await setOnlyRole(workspaceId, id, role!.id, true);
        } else {
          const roleIds = p.roles.map((r) => r.id);
          await prisma.$transaction([
            prisma.user.update({ where: { userid: id }, data: { roles: { disconnect: roleIds.map((rid) => ({ id: rid })) } } }),
            prisma.roleMember.deleteMany({ where: { userId: id, roleId: { in: roleIds } } }),
            prisma.departmentMember.deleteMany({ where: { userId: id, workspaceGroupId: workspaceId } }),
            prisma.workspaceMember.deleteMany({ where: { userId: id, workspaceGroupId: workspaceId } }),
            prisma.rank.deleteMany({ where: { userId: id, workspaceGroupId: workspaceId } }),
          ]);
          invalidatePermissionsCache(id, workspaceId);
        }
        done.push(String(id));
      }

      if (done.length) {
        await audit(workspaceId, userId, action === "move" ? "settings.users.bulk_move" : "settings.users.bulk_remove", "users", {
          count: done.length,
          userIds: done,
          ...(role ? { role: role.id, roleName: role.name } : {}),
        });
      }
      return res.status(200).json({ success: true, done, skipped });
    },
  },
  { rateLimit: { max: 20, windowMs: 60_000 } }
);
