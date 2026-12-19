import prisma from "@/utils/database";
import { sessionRoute, fail, userIdParam, intParam } from "@/lib/sessions/route";
import { requireMember } from "@/lib/sessions/queries";
import { audit } from "@/lib/sessions/log";
import { generateSessionTimeMessage } from "@/utils/sessionMessage";

/**
 * Add a manual block of activity time for someone.
 * POST { userId, minutes (1-1440) } → { success }   Needs "activity_adjustments".
 * (Firefli accepted any number of minutes, for anyone, even outside the workspace.)
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      if (!access.isAdmin && !access.permissions.has("activity_adjustments")) fail(403, "You don't have permission to add activity");
      const target = userIdParam(req.body?.userId);
      const minutes = intParam(Number(req.body?.minutes), "minutes", 1, 24 * 60);
      await requireMember(workspaceId, target);

      const end = new Date();
      const start = new Date(end.getTime() - minutes * 60_000);
      await prisma.activitySession.create({
        data: {
          userId: target,
          active: false,
          startTime: start,
          endTime: end,
          sessionMessage: generateSessionTimeMessage("Manual Session", start),
          workspaceGroupId: workspaceId,
        },
      });
      await audit(workspaceId, userId, "activity.add", `user:${target}`, { minutes });
      return res.status(200).json({ success: true });
    },
  },
  { rateLimit: { max: 30, windowMs: 60_000 } }
);
