import prisma from "@/utils/database";
import { fail } from "@/lib/sessions/route";
import type { WorkspaceAccess } from "@/lib/sessions/access";
import { invalidatePermissionsCache } from "@/utils/permissionsManager";

/**
 * Shared rules for workspace settings (roles and the user list). Written for Crewbase.
 *
 * "Owner" means the workspace owner (workspaceMember.isAdmin).
 * "Admin" means the owner or anyone whose role has the "admin" permission.
 * Only the owner can hand out or take away the admin permission, so an admin
 * can't lock the owner out or make new admins behind their back.
 */

export function requireAdmin(access: WorkspaceAccess) {
  if (!access.isAdmin) fail(403, "You need the Admin permission to change workspace settings");
}

export async function isOwner(workspaceId: number, userId: bigint) {
  const m = await prisma.workspaceMember.findUnique({
    where: { workspaceGroupId_userId: { workspaceGroupId: workspaceId, userId } },
    select: { isAdmin: true },
  });
  return !!m?.isAdmin;
}

/** A role that belongs to this workspace, or a 404. */
export async function findRole(workspaceId: number, roleId: unknown) {
  if (typeof roleId !== "string" || roleId.length > 64) fail(400, "Pick a role");
  const role = await prisma.role.findFirst({ where: { id: roleId as string, workspaceGroupId: workspaceId } });
  if (!role) fail(404, "That role isn't in this workspace");
  return role!;
}

const PERMISSION_NAME = /^[a-z0-9_:.\-]{1,80}$/i;

export function cleanPermissions(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail(400, "Permissions must be a list");
  const list = (value as unknown[]).filter((p): p is string => typeof p === "string" && PERMISSION_NAME.test(p));
  if (list.length !== (value as unknown[]).length) fail(400, "One of the permissions isn't valid");
  if (list.length > 400) fail(400, "Too many permissions");
  return Array.from(new Set(list));
}

export function cleanGroupRoles(value: unknown): number[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail(400, "Group ranks must be a list");
  const list = (value as unknown[]).map((v) => Number(v));
  if (list.some((n) => !Number.isSafeInteger(n) || n <= 0)) fail(400, "One of the group ranks isn't valid");
  if (list.length > 255) fail(400, "Too many group ranks");
  return Array.from(new Set(list));
}

export function cleanColor(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^(#[0-9a-f]{3,8}|[a-z]+(-[a-z0-9]+)*)$/i.test(value) || value.length > 40)
    fail(400, "That colour isn't valid");
  return value as string;
}

/** Give someone exactly one role in this workspace (replacing any others they had here). */
export async function setOnlyRole(workspaceId: number, userId: bigint, roleId: string, manuallyAdded: boolean) {
  const current = await prisma.role.findMany({
    where: { workspaceGroupId: workspaceId, members: { some: { userid: userId } } },
    select: { id: true },
  });
  const drop = current.map((r) => r.id).filter((id) => id !== roleId);
  await prisma.$transaction([
    prisma.user.update({
      where: { userid: userId },
      data: { roles: { disconnect: drop.map((id) => ({ id })), connect: { id: roleId } } },
    }),
    prisma.roleMember.deleteMany({ where: { userId, roleId: { in: drop } } }),
    prisma.roleMember.upsert({
      where: { roleId_userId: { roleId, userId } },
      update: { manuallyAdded },
      create: { roleId, userId, manuallyAdded },
    }),
  ]);
  invalidatePermissionsCache(userId, workspaceId);
  return current.map((r) => r.id);
}

/**
 * Make the RoleMember list match the roles someone actually has in this workspace,
 * and refresh their permissions. Used after promotions, demotions and terminations.
 */
export async function syncRoleMembers(workspaceId: number, userId: bigint) {
  const roles = await prisma.role.findMany({
    where: { workspaceGroupId: workspaceId, members: { some: { userid: userId } } },
    select: { id: true },
  });
  const keep = roles.map((r) => r.id);
  await prisma.$transaction([
    prisma.roleMember.deleteMany({ where: { userId, role: { workspaceGroupId: workspaceId }, roleId: { notIn: keep } } }),
    prisma.roleMember.createMany({ data: keep.map((roleId) => ({ roleId, userId, manuallyAdded: false })), skipDuplicates: true }),
  ]);
  invalidatePermissionsCache(userId, workspaceId);
}
