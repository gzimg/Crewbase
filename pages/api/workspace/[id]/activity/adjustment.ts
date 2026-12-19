import prisma from "@/utils/database";
import { sessionRoute, fail, userIdParam, intParam, textParam } from "@/lib/sessions/route";
import { requireMember, toJson } from "@/lib/sessions/queries";
import { audit } from "@/lib/sessions/log";

/**
 * Award or remove activity minutes, with a reason.
 * POST { userId, minutes (1-1000), action?: "award" | "remove", reason? } → { success, adjustment }
 * Needs "activity_adjustments". The person must be in this workspace.
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      if (!access.isAdmin && !access.permissions.has("activity_adjustments")) fail(403, "You don't have permission to adjust activity");
      const target = userIdParam(req.body?.userId);
      const minutes = intParam(Math.trunc(Number(req.body?.minutes)), "minutes", 1, 1000);
      const action = req.body?.action || "award";
      if (action !== "award" && action !== "remove") fail(400, "Invalid action");
      const reason = textParam(req.body?.reason, "Reason", 500, false) || null;
      await requireMember(workspaceId, target);

      const signed = action === "remove" ? -minutes : minutes;
      const adjustment = await prisma.activityAdjustment.create({
        data: { userId: target, actorId: userId, workspaceGroupId: workspaceId, minutes: signed, reason },
        include: { actor: { select: { username: true } } },
      });
      await audit(workspaceId, userId, "activity.adjustment", `user:${target}`, { minutes: signed, reason, actorId: String(userId), userId: String(target) });
      return res.status(200).json({ success: true, adjustment: toJson(adjustment) });
    },
  },
  { rateLimit: { max: 30, windowMs: 60_000 } }
);
