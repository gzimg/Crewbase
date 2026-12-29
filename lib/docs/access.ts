import prisma from "@/utils/database";
import { fail } from "@/lib/sessions/route";
import type { WorkspaceAccess } from "@/lib/sessions/access";

/**
 * Who can see and change docs and folders. Written for Crewbase.
 *
 * Anyone with Create, Edit or Delete docs (or an admin) manages docs and sees all of them.
 * Everyone else sees a doc or folder only when it's shared with one of their roles or departments.
 * Policies live in the same table but are handled by the policies area, so they're left out here.
 */

export type DocsAccess = {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  manages: boolean;
  roleIds: string[];
  departmentIds: string[];
};

export async function docsAccess(access: WorkspaceAccess): Promise<DocsAccess> {
  const has = (p: string) => access.isAdmin || access.permissions.has(p);
  const memberships = await prisma.departmentMember.findMany({
    where: { workspaceGroupId: BigInt(access.workspaceId), userId: access.userId },
    select: { departmentId: true },
  });
  const canCreate = has("create_docs");
  const canEdit = has("edit_docs");
  const canDelete = has("delete_docs");
  return {
    canCreate,
    canEdit,
    canDelete,
    manages: canCreate || canEdit || canDelete,
    roleIds: access.roleIds,
    departmentIds: memberships.map((m) => String(m.departmentId)),
  };
}

/** Prisma filter for the docs (or folders) this person can see. */
export function sharedWithMe(docs: DocsAccess) {
  if (docs.manages) return {};
  const or: any[] = [];
  if (docs.roleIds.length) or.push({ roles: { some: { id: { in: docs.roleIds } } } });
  if (docs.departmentIds.length) or.push({ departments: { some: { id: { in: docs.departmentIds } } } });
  return or.length ? { OR: or } : { id: "00000000-0000-0000-0000-000000000000" };
}

export function docWhere(workspaceId: number, docs: DocsAccess, extra: Record<string, unknown> = {}) {
  return { workspaceGroupId: BigInt(workspaceId), requiresAcknowledgment: false, ...sharedWithMe(docs), ...extra };
}

export function folderWhere(workspaceId: number, docs: DocsAccess, extra: Record<string, unknown> = {}) {
  return { workspaceGroupId: BigInt(workspaceId), ...sharedWithMe(docs), ...extra };
}

/**
 * Check a list of role and department IDs from the browser: keep only ones that belong to this
 * workspace, and require at least one so nothing ends up shared with nobody.
 */
export async function cleanAudience(workspaceId: number, roles: unknown, departments: unknown) {
  const ids = (v: unknown) => (Array.isArray(v) ? Array.from(new Set(v.filter((x): x is string => typeof x === "string" && x.length <= 64))).slice(0, 200) : []);
  const [validRoles, validDepartments] = await Promise.all([
    prisma.role.findMany({ where: { id: { in: ids(roles) }, workspaceGroupId: workspaceId }, select: { id: true, name: true } }),
    prisma.department.findMany({ where: { id: { in: ids(departments) }, workspaceGroupId: workspaceId }, select: { id: true, name: true } }),
  ]);
  if (!validRoles.length && !validDepartments.length) fail(400, "Choose at least one role or department to share this with");
  return { roles: validRoles, departments: validDepartments };
}

/** Turn bigints and dates into JSON-safe values. */
export function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (_, v) => (typeof v === "bigint" ? v.toString() : v)));
}
