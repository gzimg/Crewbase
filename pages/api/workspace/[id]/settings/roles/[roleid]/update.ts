import prisma from "@/utils/database";
import { sessionRoute, fail, textParam } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { fetchworkspace } from "@/utils/configEngine";
import { getGroupRoles } from "@/utils/roblox";
import { requireAdmin, findRole, isOwner, cleanPermissions, cleanGroupRoles, cleanColor } from "@/lib/workspace/admin";
import { invalidatePermissionsCache } from "@/utils/permissionsManager";

/**
 * Save a role. Rewritten for Crewbase.
 * POST { name, permissions, groupRoles, color } → { success }
 * The role must belong to this workspace (Firefli let an admin of any workspace edit
 * any role). Each Roblox rank can only be linked to one role, the Guest rank can't be
 * linked, and only the owner can add or remove the Admin permission.
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      requireAdmin(access);
      const role = await findRole(workspaceId, req.query.roleid);
      const body = req.body || {};
      const name = textParam(body.name ?? "", "Role name", 60, false).trim() || "Untitled role";
      const permissions = cleanPermissions(body.permissions);
      const groupRoles = cleanGroupRoles(body.groupRoles);
      const color = cleanColor(body.color);

      if (permissions.includes("admin") !== role.permissions.includes("admin") && !(await isOwner(workspaceId, userId)))
        fail(403, "Only the workspace owner can add or remove the Admin permission");

      if (groupRoles.length) {
        const workspace = await fetchworkspace(workspaceId);
        if (!workspace) fail(404, "Workspace not found");
        const robloxRoles = await getGroupRoles(Number(workspace!.groupId)).catch(() => [] as any[]);
        const guest = robloxRoles.find((r: any) => r.rank === 0);
        if (guest && groupRoles.includes(guest.id)) fail(400, "The Guest rank can't be linked to a role");
        const clash = await prisma.role.findFirst({
          where: { workspaceGroupId: workspaceId, id: { not: role.id }, groupRoles: { hasSome: groupRoles } },
          select: { name: true },
        });
        if (clash) fail(400, `Each rank can only be linked to one role. “${clash.name}” already has one of these ranks.`);
      }

      const after = await prisma.role.update({ where: { id: role.id }, data: { name, permissions, groupRoles, color } });
      invalidatePermissionsCache(undefined, workspaceId);
      await audit(workspaceId, userId, "settings.roles.update", `role:${role.id}`, { roleName: after.name, before: role, after });
      return res.status(200).json({ success: true });
    },
  },
  { rateLimit: { max: 60, windowMs: 60_000 } }
);
