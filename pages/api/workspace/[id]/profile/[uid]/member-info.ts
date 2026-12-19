import prisma from "@/utils/database";
import { sessionRoute, fail, userIdParam, intParam, textParam } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";

/**
 * Edit a member's details: departments, line manager, timezone, birthday, Discord ID and email.
 * PATCH { departmentIds?, lineManagerId?, timezone?, birthdayDay?, birthdayMonth?, discordId?, email? } → { success }
 * Needs "edit_member_details".
 *
 * Firefli would add anyone to the workspace if you edited a user ID that wasn't
 * a member, and didn't check any of the values. Now the person must already
 * hold a role here, and every value is checked.
 */
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export default sessionRoute(
  {
    PATCH: async ({ req, res, workspaceId, userId, access }) => {
      if (!access.isAdmin && !access.permissions.has("edit_member_details")) fail(403, "You don't have permission to edit member details");
      const target = userIdParam(req.query.uid);
      const b = req.body || {};

      const person = await prisma.user.findFirst({
        where: { userid: target, roles: { some: { workspaceGroupId: workspaceId } } },
        select: { userid: true },
      });
      if (!person) fail(404, "That person isn't a member of this workspace");

      const data: Record<string, unknown> = {};
      if (b.lineManagerId !== undefined) {
        if (b.lineManagerId === null || b.lineManagerId === "") data.lineManagerId = null;
        else {
          const managerId = userIdParam(b.lineManagerId, "line manager");
          if (managerId === target) fail(400, "Someone can't be their own line manager");
          const manager = await prisma.user.findFirst({ where: { userid: managerId, roles: { some: { workspaceGroupId: workspaceId } } }, select: { userid: true } });
          if (!manager) fail(400, "The line manager must be a member of this workspace");
          data.lineManagerId = managerId;
        }
      }
      if (b.timezone !== undefined) {
        const tz = textParam(b.timezone, "Timezone", 64, false);
        // Normally a name like "America/New_York"; older profiles may use other formats
        if (tz && !/^[A-Za-z0-9_+\-\/: ]+$/.test(tz)) fail(400, "Unknown timezone");
        data.timezone = tz || null;
      }
      if (b.discordId !== undefined) {
        const d = b.discordId === null ? "" : String(b.discordId).trim();
        if (d && !/^\d{15,21}$/.test(d)) fail(400, "A Discord ID is a long number, like 123456789012345678");
        data.discordId = d || null;
      }
      if (b.email !== undefined) {
        const e = b.email === null ? "" : String(b.email).trim();
        if (e && (e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) fail(400, "That email address doesn't look right");
        data.email = e || null;
      }

      let birthday: { birthdayDay?: number | null; birthdayMonth?: number | null } | null = null;
      if (b.birthdayDay !== undefined || b.birthdayMonth !== undefined) {
        const clear = (b.birthdayDay === null || b.birthdayDay === "") && (b.birthdayMonth === null || b.birthdayMonth === "");
        if (clear) birthday = { birthdayDay: null, birthdayMonth: null };
        else {
          const month = intParam(Number(b.birthdayMonth), "birthday month", 1, 12);
          const day = intParam(Number(b.birthdayDay), "birthday day", 1, DAYS_IN_MONTH[month - 1]);
          birthday = { birthdayDay: day, birthdayMonth: month };
        }
      }

      let departmentIds: string[] | null = null;
      if (b.departmentIds !== undefined) {
        if (!Array.isArray(b.departmentIds)) fail(400, "Invalid departments");
        departmentIds = Array.from(new Set(b.departmentIds.map(String))) as string[];
        if (departmentIds.length > 50) fail(400, "Too many departments");
        if (departmentIds.length) {
          const found = await prisma.department.count({ where: { id: { in: departmentIds }, workspaceGroupId: workspaceId } });
          if (found !== departmentIds.length) fail(400, "One of those departments isn't part of this workspace");
        }
      }

      await prisma.$transaction(async (tx) => {
        await tx.workspaceMember.upsert({
          where: { workspaceGroupId_userId: { workspaceGroupId: workspaceId, userId: target } },
          update: data as any,
          create: { workspaceGroupId: workspaceId, userId: target, joinDate: new Date(), ...(data as any) },
        });
        if (departmentIds) {
          await tx.departmentMember.deleteMany({ where: { workspaceGroupId: workspaceId, userId: target } });
          if (departmentIds.length) {
            await tx.departmentMember.createMany({ data: departmentIds.map((departmentId) => ({ departmentId, workspaceGroupId: workspaceId, userId: target })) });
          }
        }
        if (birthday) await tx.user.update({ where: { userid: target }, data: birthday });
      });

      await audit(workspaceId, userId, "member.details.update", `user:${target}`, { fields: Object.keys(data).concat(birthday ? ["birthday"] : [], departmentIds ? ["departments"] : []) });
      return res.status(200).json({ success: true });
    },
  },
  { rateLimit: { max: 30, windowMs: 60_000 } }
);
