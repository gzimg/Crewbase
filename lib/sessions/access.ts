import prisma from "@/utils/database";

/**
 * Who someone is inside a workspace, for the sessions system.
 *
 * Permissions are the union of every role the person holds in the workspace
 * plus anything granted by departments they belong to. (Firefli only read the
 * first role, so people with two roles lost the second role's permissions.)
 */

export const SESSION_KINDS = ["shift", "training", "event", "other"] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

export type SessionAction =
  | "see"
  | "assign"
  | "claim"
  | "unscheduled"
  | "scheduled"
  | "manage"
  | "notes"
  | "assign_tag"
  | "edit_concluded";

export type WorkspaceAccess = {
  userId: bigint;
  workspaceId: number;
  isMember: boolean;
  isAdmin: boolean;
  permissions: Set<string>;
  roleIds: string[];
};

/** Normalise a session's stored type ("Shift", null, "weird") to one of the four kinds. */
export function kindOf(type: string | null | undefined): SessionKind {
  const t = (type || "other").toLowerCase();
  return (SESSION_KINDS as readonly string[]).includes(t) ? (t as SessionKind) : "other";
}

export async function getWorkspaceAccess(userId: number | bigint | string, workspaceId: number): Promise<WorkspaceAccess> {
  const uid = BigInt(userId);
  const user = await prisma.user.findUnique({
    where: { userid: uid },
    select: {
      roles: { where: { workspaceGroupId: workspaceId }, select: { id: true, permissions: true } },
      workspaceMemberships: { where: { workspaceGroupId: workspaceId }, select: { isAdmin: true } },
    },
  });

  const roles = user?.roles || [];
  const membership = user?.workspaceMemberships?.[0];
  const permissions = new Set<string>();
  for (const r of roles) for (const p of r.permissions || []) permissions.add(p);

  const roleIds = roles.map((r) => String(r.id));
  if (user && (membership || roles.length)) {
    try {
      const { departmentPermissions } = await import("@/utils/departments");
      for (const p of await departmentPermissions(workspaceId, uid, roleIds)) permissions.add(p);
    } catch {
      // Departments are optional; ignore if they can't be read
    }
  }

  return {
    userId: uid,
    workspaceId,
    // A member holds at least one role here, or is the owner. A bare membership row
    // isn't enough: older versions created those for anyone who opened certain pages.
    isMember: roles.length > 0 || !!membership?.isAdmin,
    isAdmin: !!membership?.isAdmin || permissions.has("admin"),
    permissions,
    roleIds,
  };
}

/** Can this person do `action` on sessions of this kind? Admins can do everything. */
export function can(access: WorkspaceAccess, kind: SessionKind | string | null | undefined, action: SessionAction): boolean {
  if (access.isAdmin) return true;
  return access.permissions.has(`sessions_${kindOf(kind)}_${action}`);
}

/** Can this person do `action` on at least one kind of session? */
export function canAny(access: WorkspaceAccess, action: SessionAction): boolean {
  return SESSION_KINDS.some((k) => can(access, k, action));
}

/** The kinds of session this person may see. */
export function visibleKinds(access: WorkspaceAccess): SessionKind[] {
  return SESSION_KINDS.filter((k) => can(access, k, "see"));
}
