import prisma from "@/utils/database";
import { sessionRoute, fail, textParam } from "@/lib/sessions/route";
import { toJson } from "@/lib/sessions/queries";
import { audit } from "@/lib/sessions/log";

/**
 * Create a quota. POST {
 *   name, type, value? (not for "custom"), description?, roles: roleId[], departments: departmentId[],
 *   sessionType?: "shift" | "training" | "event" | "other" | null, completionType?: "user_complete" | "manager_signoff"
 * } → { success, quota }      Needs "create_quotas".
 *
 * Roles and departments must belong to this workspace, and targets must be sensible
 * numbers. (Firefli accepted anything, including negative targets and other workspaces' roles.)
 */
const TYPES = [
  "mins",
  "sessions_hosted",
  "sessions_secondary_host",
  "sessions_attended",
  "sessions_logged",
  "alliance_visits",
  "recommendation_submissions",
  "recommendation_votes",
  "custom",
] as const;
const SESSION_TYPES = ["shift", "training", "event", "other"];
const MAX_TARGET: Record<string, number> = { mins: 100_000 };

export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      if (!access.isAdmin && !access.permissions.has("create_quotas")) fail(403, "You don't have permission to create quotas");
      const b = req.body || {};
      const name = textParam(b.name, "Name", 100);
      const description = textParam(b.description, "Description", 1000, false) || null;
      const type = String(b.type || "");
      if (!(TYPES as readonly string[]).includes(type)) fail(400, "Invalid quota type");
      const isCustom = type === "custom";

      let value: number | undefined;
      if (!isCustom) {
        value = Number(b.value);
        if (!Number.isInteger(value) || value < 1 || value > (MAX_TARGET[type] ?? 10_000)) fail(400, "Enter a whole number target above 0");
      }

      const roleIds: string[] = Array.isArray(b.roles) ? Array.from(new Set(b.roles.map(String))) : [];
      const deptIds: string[] = Array.isArray(b.departments) ? Array.from(new Set(b.departments.map(String))) : [];
      if (!roleIds.length && !deptIds.length) fail(400, "Pick at least one role or department");
      if (roleIds.length + deptIds.length > 100) fail(400, "Too many roles or departments");

      const [roles, depts] = await Promise.all([
        roleIds.length ? prisma.role.findMany({ where: { id: { in: roleIds }, workspaceGroupId: workspaceId }, select: { id: true, name: true } }) : [],
        deptIds.length ? prisma.department.findMany({ where: { id: { in: deptIds }, workspaceGroupId: workspaceId }, select: { id: true } }) : [],
      ]);
      if (roles.length !== roleIds.length || depts.length !== deptIds.length) fail(400, "One of those roles or departments isn't part of this workspace");

      const sessionType =
        !isCustom && b.sessionType && ["sessions_hosted", "sessions_secondary_host", "sessions_attended", "sessions_logged"].includes(type)
          ? String(b.sessionType)
          : null;
      if (sessionType && !SESSION_TYPES.includes(sessionType)) fail(400, "Invalid session type");
      const completionType = isCustom ? (b.completionType === "user_complete" ? "user_complete" : "manager_signoff") : undefined;

      const count = await prisma.quota.count({ where: { workspaceGroupId: workspaceId } });
      if (count >= 200) fail(400, "This workspace has too many quotas. Delete some old ones first.");

      const quota = await prisma.quota.create({
        data: {
          name,
          type,
          description,
          workspaceGroupId: workspaceId,
          ...(value !== undefined ? { value } : {}),
          ...(sessionType ? { sessionType } : {}),
          ...(completionType ? { completionType } : {}),
          quotaRoles: { create: roles.map((r) => ({ roleId: r.id })) },
          quotaDepartments: { create: depts.map((d) => ({ departmentId: d.id })) },
        } as any,
        include: { quotaRoles: { include: { role: true } }, quotaDepartments: { include: { department: true } } },
      });

      await audit(workspaceId, userId, "activity.quota.create", `quota:${quota.id}`, {
        id: quota.id,
        name,
        type,
        value: value ?? null,
        roles: roles.map((r) => r.name),
      });
      return res.status(200).json({ success: true, quota: toJson(quota) });
    },
  },
  { rateLimit: { max: 10, windowMs: 60_000 } }
);
