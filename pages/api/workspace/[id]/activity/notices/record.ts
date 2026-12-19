import prisma from "@/utils/database";
import { sessionRoute, fail, userIdParam } from "@/lib/sessions/route";
import { requireMember } from "@/lib/sessions/queries";
import { audit } from "@/lib/sessions/log";
import { noticeDates, noticeReason } from "@/lib/activity/notices";

/**
 * Record an approved notice for a staff member (for managers).
 * POST { userId, startTime, endTime, reason } → 201 { success, message, notice }   Needs "record_notices".
 * The person must already be in this workspace. (Firefli would create notices
 * for any Roblox user, adding them to the database if needed.)
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      if (!access.isAdmin && !access.permissions.has("record_notices")) fail(403, "Insufficient permissions");
      const target = userIdParam(req.body?.userId);
      const { start, end } = noticeDates(req.body?.startTime, req.body?.endTime, { allowPast: true });
      const reason = noticeReason(req.body?.reason);
      await requireMember(workspaceId, target);

      const notice = await prisma.inactivityNotice.create({
        data: { userId: target, workspaceGroupId: workspaceId, startTime: start, endTime: end, reason, reviewed: true, approved: true, approvedAt: new Date() } as any,
      });
      await audit(workspaceId, userId, "notice.record", `notice:${notice.id}`, { userId: String(target), startTime: start, endTime: end });
      return res.status(201).json({
        success: true,
        message: "Notice created successfully",
        notice: { id: notice.id, startTime: notice.startTime, endTime: notice.endTime, reason: notice.reason, approved: notice.approved, reviewed: notice.reviewed },
      });
    },
  },
  { rateLimit: { max: 20, windowMs: 60_000 } }
);
