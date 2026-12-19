import prisma from "@/utils/database";
import { getConfig } from "@/utils/configEngine";
import { sessionRoute, fail } from "@/lib/sessions/route";
import { sessionMinutes } from "@/lib/activity/minutes";

/**
 * New in Crewbase: download this period's activity as a spreadsheet (CSV).
 * GET → text/csv, one row per staff member. Needs "view_activity".
 * The period starts at the last activity reset.
 */
const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Stop spreadsheet apps treating names that start with = + - @ as formulas
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export default sessionRoute({
  GET: async ({ res, workspaceId, access }) => {
    if (!access.isAdmin && !access.permissions.has("view_activity")) fail(403, "You don't have permission to export activity");
    const gid = BigInt(workspaceId);

    const [lastReset, cfg, members] = await Promise.all([
      prisma.activityReset.findFirst({ where: { workspaceGroupId: workspaceId }, orderBy: { resetAt: "desc" }, select: { resetAt: true } }),
      getConfig("activity", workspaceId).catch(() => null) as Promise<any>,
      prisma.user.findMany({
        where: { roles: { some: { workspaceGroupId: workspaceId } } },
        select: { userid: true, username: true, roles: { where: { workspaceGroupId: workspaceId }, select: { name: true } } },
        take: 5000,
      }),
    ]);
    const since = lastReset?.resetAt || new Date("2025-01-01");
    const idleEnabled = cfg?.idleTimeEnabled ?? true;
    const now = Date.now();

    const [sessions, adjustments, hosted, attended] = await Promise.all([
      prisma.activitySession.findMany({
        where: { workspaceGroupId: gid, startTime: { gte: since }, archived: { not: true } },
        select: { userId: true, startTime: true, endTime: true, active: true, idleTime: true, messages: true },
      }),
      prisma.activityAdjustment.findMany({
        where: { workspaceGroupId: workspaceId, createdAt: { gte: since }, archived: { not: true } },
        select: { userId: true, minutes: true },
      }),
      prisma.session.groupBy({
        by: ["ownerId"],
        where: { sessionType: { workspaceGroupId: workspaceId }, date: { gte: since, lte: new Date() }, ownerId: { not: null } },
        _count: { _all: true },
      }),
      prisma.sessionUser.groupBy({
        by: ["userid"],
        where: { session: { sessionType: { workspaceGroupId: workspaceId }, date: { gte: since, lte: new Date() } } },
        _count: { _all: true },
      }),
    ]);

    type Row = { minutes: number; idle: number; messages: number; count: number; adjust: number };
    const rows = new Map<string, Row>();
    const row = (id: string) => rows.get(id) || (rows.set(id, { minutes: 0, idle: 0, messages: 0, count: 0, adjust: 0 }), rows.get(id)!);
    for (const s of sessions) {
      const r = row(String(s.userId));
      r.minutes += sessionMinutes(s, { idleEnabled, now });
      r.idle += Number(s.idleTime || 0);
      r.messages += s.messages || 0;
      r.count++;
    }
    for (const a of adjustments) row(String(a.userId)).adjust += a.minutes;
    const hostedBy = new Map(hosted.map((h) => [String(h.ownerId), h._count._all]));
    const attendedBy = new Map(attended.map((a) => [String(a.userid), a._count._all]));

    const header = ["Username", "Roblox user ID", "Role", "Minutes in game", "Minutes adjusted", "Total minutes", "Minutes away", "Messages", "Times in game", "Sessions hosted", "Session roles"];
    const lines = [header.join(",")];
    const list = members
      .map((m) => {
        const id = String(m.userid);
        const r = rows.get(id) || { minutes: 0, idle: 0, messages: 0, count: 0, adjust: 0 };
        const mins = Math.round(r.minutes);
        return { m, id, r, mins, total: mins + r.adjust };
      })
      .sort((a, b) => b.total - a.total);
    for (const { m, id, r, mins, total } of list) {
      lines.push(
        [m.username || "", id, m.roles.map((x) => x.name).join(" / "), mins, r.adjust, total, Math.round(r.idle), r.messages, r.count, hostedBy.get(id) || 0, attendedBy.get(id) || 0]
          .map(cell)
          .join(",")
      );
    }

    const day = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="crewbase-activity-${workspaceId}-${day}.csv"`);
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).send("\uFEFF" + lines.join("\r\n") + "\r\n");
  },
});
