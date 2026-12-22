import prisma from "@/utils/database";
import { sessionRoute, fail } from "@/lib/sessions/route";

/**
 * Needs attention: staff who haven't been active in game for a while and aren't on
 * an inactivity notice. New in Crewbase.
 *
 * GET ?days=7            → { success, days, people: [...] }
 * GET ?days=7&format=csv → a spreadsheet of the same list
 *
 * People who joined within the window, or are on an approved notice right now,
 * are left out. Needs View activity.
 */
type Person = {
  userId: string;
  username: string | null;
  picture: string | null;
  roles: string[];
  lastActive: string | null;
  daysQuiet: number | null;
  noticeEnded: string | null;
};

const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formulas
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export default sessionRoute({
  GET: async ({ req, res, workspaceId, access }) => {
    if (!access.isAdmin && !access.permissions.has("view_activity")) fail(403, "You need the View activity permission");
    const days = Math.min(90, Math.max(3, parseInt(String(req.query.days || "7")) || 7));
    const now = new Date();
    const cutoff = new Date(now.getTime() - days * 86400_000);
    const ws = BigInt(workspaceId);

    const [staff, lastSessions, onNotice, recentNotices] = await Promise.all([
      prisma.user.findMany({
        where: { roles: { some: { workspaceGroupId: workspaceId } } },
        select: {
          userid: true,
          username: true,
          picture: true,
          roles: { where: { workspaceGroupId: workspaceId }, select: { name: true } },
          workspaceMemberships: { where: { workspaceGroupId: workspaceId }, select: { joinDate: true, isAdmin: true } },
        },
        take: 5000,
      }),
      prisma.activitySession.groupBy({
        by: ["userId"],
        where: { workspaceGroupId: ws },
        _max: { startTime: true, endTime: true },
      }),
      prisma.inactivityNotice.findMany({
        where: { workspaceGroupId: ws, approved: true, revoked: { not: true }, startTime: { lte: now }, OR: [{ endTime: null }, { endTime: { gte: now } }] },
        select: { userId: true },
      }),
      prisma.inactivityNotice.findMany({
        where: { workspaceGroupId: ws, approved: true, revoked: { not: true }, endTime: { gte: cutoff, lt: now } },
        select: { userId: true, endTime: true },
        orderBy: { endTime: "desc" },
      }),
    ]);

    const last = new Map<string, Date>();
    for (const row of lastSessions) {
      const a = row._max.endTime, b = row._max.startTime;
      const latest = a && b ? (a > b ? a : b) : a || b;
      if (latest) last.set(String(row.userId), latest);
    }
    const away = new Set(onNotice.map((n) => String(n.userId)));
    const backFrom = new Map<string, Date>();
    for (const n of recentNotices) if (n.endTime && !backFrom.has(String(n.userId))) backFrom.set(String(n.userId), n.endTime);

    const people: Person[] = [];
    for (const u of staff) {
      const id = String(u.userid);
      if (away.has(id)) continue;
      const m = u.workspaceMemberships[0];
      if (m?.isAdmin) continue;
      if (m?.joinDate && m.joinDate > cutoff) continue; // too new to judge
      const seen = last.get(id) || null;
      if (seen && seen >= cutoff) continue;
      // Just back from a notice: count from the day it ended
      const back = backFrom.get(id);
      if (back && (!seen || back > seen) && back >= cutoff) continue;
      people.push({
        userId: id,
        username: u.username,
        picture: u.picture,
        roles: u.roles.map((r) => r.name),
        lastActive: seen ? seen.toISOString() : null,
        daysQuiet: seen ? Math.floor((now.getTime() - seen.getTime()) / 86400_000) : null,
        noticeEnded: back ? back.toISOString() : null,
      });
    }
    // Never active first, then the longest quiet
    people.sort((a, b) => (a.lastActive === b.lastActive ? 0 : !a.lastActive ? -1 : !b.lastActive ? 1 : a.lastActive < b.lastActive ? -1 : 1));

    if (req.query.format === "csv") {
      const rows = [
        ["Username", "Roblox ID", "Roles", "Last active (UTC)", "Days quiet"],
        ...people.map((p) => [p.username, p.userId, p.roles.join("; "), p.lastActive ? p.lastActive.replace("T", " ").slice(0, 16) : "Never", p.daysQuiet ?? ""]),
      ];
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="needs-attention-${days}-days.csv"`);
      return res.status(200).send("\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n"));
    }

    return res.status(200).json({ success: true, days, people });
  },
});
