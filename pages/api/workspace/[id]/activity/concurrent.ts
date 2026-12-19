import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam } from "@/lib/sessions/route";

/**
 * Who else was in game during an activity session.
 * GET ?sessionId&startTime&endTime → { users, totalConcurrent }
 */
export default sessionRoute({
  GET: async ({ req, res, workspaceId }) => {
    const sessionId = uuidParam(req.query.sessionId, "session");
    const start = new Date(String(req.query.startTime));
    const end = new Date(String(req.query.endTime));
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) fail(400, "Invalid times");
    if (end.getTime() - start.getTime() > 2 * 24 * 3600_000) fail(400, "That time range is too long");

    // Overlapping: started before this ended, and ended after this started (or still going)
    const sessions = await prisma.activitySession.findMany({
      where: {
        workspaceGroupId: workspaceId,
        id: { not: sessionId },
        archived: { not: true },
        startTime: { lte: end },
        OR: [{ endTime: { gte: start } }, { endTime: null, active: true }],
      },
      include: { user: { select: { userid: true, username: true, picture: true } } },
      orderBy: { startTime: "asc" },
      take: 500,
    });

    const seen = new Map<string, any>();
    for (const s of sessions) {
      const id = s.userId.toString();
      if (seen.has(id)) continue;
      const sEnd = s.endTime || end;
      seen.set(id, {
        userId: id,
        username: s.user?.username || "Unknown user",
        picture: s.user?.picture || null,
        sessionId: s.id,
        startTime: s.startTime,
        endTime: s.endTime,
        duration: s.endTime ? Math.floor((s.endTime.getTime() - s.startTime.getTime()) / 60_000) : null,
        overlapStart: new Date(Math.max(start.getTime(), s.startTime.getTime())),
        overlapEnd: new Date(Math.min(end.getTime(), sEnd.getTime())),
      });
    }
    const users = Array.from(seen.values());
    return res.status(200).json({ users, totalConcurrent: users.length });
  },
});
