import prisma from "@/utils/database";
import { sessionRoute, fail } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";

/**
 * New in Crewbase: "I'm back early".
 * GET  → { success, notice }  your approved notice that's running right now, if any
 * POST → { success }          ends it now, so your activity counts again from today
 */
async function current(workspaceId: number, userId: bigint) {
  const now = new Date();
  return prisma.inactivityNotice.findFirst({
    where: { userId, workspaceGroupId: workspaceId, approved: true, revoked: { not: true }, startTime: { lte: now }, endTime: { gt: now } },
    orderBy: { endTime: "desc" },
    select: { id: true, startTime: true, endTime: true, reason: true },
  });
}

export default sessionRoute(
  {
    GET: async ({ res, workspaceId, userId }) => {
      return res.status(200).json({ success: true, notice: await current(workspaceId, userId) });
    },
    POST: async ({ res, workspaceId, userId }) => {
      const notice = await current(workspaceId, userId);
      if (!notice) fail(404, "You don't have a notice running right now");
      await prisma.inactivityNotice.update({ where: { id: notice!.id }, data: { endTime: new Date() } });
      await audit(workspaceId, userId, "notice.back_early", `notice:${notice!.id}`, { plannedEnd: notice!.endTime });
      return res.status(200).json({ success: true });
    },
  },
  { rateLimit: { max: 5, windowMs: 60_000 } }
);
