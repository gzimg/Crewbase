import prisma from "@/utils/database";
import { sessionRoute } from "@/lib/sessions/route";

/**
 * Who's away: approved inactivity notices happening now or starting in the next
 * 7 days. Names and dates only, never the reason. New in Crewbase.
 * GET → { success, now: [...], soon: [...] }
 */
export default sessionRoute({
  GET: async ({ res, workspaceId }) => {
    const ws = BigInt(workspaceId);
    const now = new Date();
    const week = new Date(now.getTime() + 7 * 86400_000);
    const notices = await prisma.inactivityNotice.findMany({
      where: {
        workspaceGroupId: ws,
        approved: true,
        revoked: { not: true },
        startTime: { lte: week },
        OR: [{ endTime: null }, { endTime: { gte: now } }],
        user: { roles: { some: { workspaceGroupId: workspaceId } } },
      },
      select: { userId: true, startTime: true, endTime: true, user: { select: { username: true, picture: true } } },
      orderBy: { startTime: "asc" },
      take: 100,
    });
    const row = (n: (typeof notices)[number]) => ({
      userId: String(n.userId),
      username: n.user?.username ?? null,
      picture: n.user?.picture ?? null,
      from: n.startTime.toISOString(),
      until: n.endTime ? n.endTime.toISOString() : null,
    });
    res.setHeader("Cache-Control", "private, max-age=120");
    return res.status(200).json({
      success: true,
      now: notices.filter((n) => n.startTime <= now).map(row),
      soon: notices.filter((n) => n.startTime > now).map(row),
    });
  },
});
