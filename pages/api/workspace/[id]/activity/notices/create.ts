import prisma from "@/utils/database";
import { sessionRoute, fail } from "@/lib/sessions/route";
import { toJson } from "@/lib/sessions/queries";
import { noticeDates, noticeReason } from "@/lib/activity/notices";
import { sendNoticeNotification } from "@/utils/notice-notification";

/**
 * Ask for an inactivity notice for yourself.
 * POST { startTime, endTime (ms timestamps), reason } → { success, notice }   Needs "create_notices".
 * Dates must make sense, the reason has a length limit, and you can't stack a
 * second request on top of one that's still pending for the same days.
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      if (!access.isAdmin && !access.permissions.has("create_notices")) fail(403, "You don't have permission to request notices");
      const { start, end } = noticeDates(req.body?.startTime, req.body?.endTime);
      const reason = noticeReason(req.body?.reason);

      const overlapping = await prisma.inactivityNotice.findFirst({
        where: {
          userId,
          workspaceGroupId: workspaceId,
          revoked: { not: true },
          OR: [{ reviewed: false }, { approved: true }],
          startTime: { lt: end },
          endTime: { gt: start },
        },
        select: { id: true },
      });
      if (overlapping) fail(409, "You already have a notice for some of those days");

      const notice = await prisma.inactivityNotice.create({
        data: { userId, startTime: start, endTime: end, reason, workspaceGroupId: workspaceId },
      });
      sendNoticeNotification(workspaceId, Number(userId), "submit", { id: notice.id, startTime: notice.startTime, endTime: notice.endTime, reason }).catch(() => {});
      return res.status(200).json({ success: true, notice: toJson(notice) });
    },
  },
  { rateLimit: { max: 5, windowMs: 60_000, message: "Please wait a moment before sending another notice." } }
);
