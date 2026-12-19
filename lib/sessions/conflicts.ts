import prisma from "@/utils/database";

/**
 * New in Crewbase: double-booking protection.
 *
 * Before someone is made host or given a role in a session, we check whether
 * they're already hosting or working another session at an overlapping time
 * in the same workspace. Sessions that have ended don't count.
 */
export type Conflict = { sessionId: string; name: string; date: string; duration: number };

export async function findConflict(
  workspaceId: number,
  userId: bigint,
  session: { id: string; date: Date; duration: number | null }
): Promise<Conflict | null> {
  const start = session.date.getTime();
  const end = start + (session.duration || 30) * 60_000;
  // Look a day either side; no session lasts longer than that
  const windowStart = new Date(start - 24 * 3600_000);
  const windowEnd = new Date(end);

  const nearby = await prisma.session.findMany({
    where: {
      id: { not: session.id },
      ended: null,
      date: { gte: windowStart, lt: windowEnd },
      sessionType: { workspaceGroupId: workspaceId },
      OR: [{ ownerId: userId }, { users: { some: { userid: userId } } }],
    },
    select: { id: true, name: true, date: true, duration: true, sessionType: { select: { name: true } } },
    orderBy: { date: "asc" },
  });

  for (const s of nearby) {
    const sStart = s.date.getTime();
    const sEnd = sStart + (s.duration || 30) * 60_000;
    if (sStart < end && start < sEnd) {
      return { sessionId: s.id, name: s.name || s.sessionType?.name || "another session", date: s.date.toISOString(), duration: s.duration || 30 };
    }
  }
  return null;
}
