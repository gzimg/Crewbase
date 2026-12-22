import prisma from "@/utils/database";
import { sessionRoute, fail } from "@/lib/sessions/route";
import { kindOf, visibleKinds } from "@/lib/sessions/access";

/**
 * Session history as a spreadsheet. New in Crewbase.
 * GET ?from=YYYY-MM-DD&to=YYYY-MM-DD → CSV
 * Only session kinds you can see are included. Up to 366 days at a time.
 */
const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const isoDay = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : null);

export default sessionRoute({
  GET: async ({ req, res, workspaceId, access }) => {
    const kinds = visibleKinds(access);
    if (!access.isAdmin && !kinds.length) fail(403, "You can't see any sessions");
    const to = isoDay(req.query.to) || new Date();
    const from = isoDay(req.query.from) || new Date(to.getTime() - 30 * 86400_000);
    const end = new Date(to.getTime() + 86400_000); // include the whole last day
    if (isNaN(from.getTime()) || isNaN(to.getTime()) || from > end) fail(400, "Pick a valid date range");
    if (end.getTime() - from.getTime() > 367 * 86400_000) fail(400, "Pick up to a year at a time");

    const sessions = await prisma.session.findMany({
      where: { sessionType: { workspaceGroupId: workspaceId }, date: { gte: from, lt: end } },
      select: {
        date: true,
        duration: true,
        name: true,
        type: true,
        ended: true,
        owner: { select: { username: true } },
        sessionType: { select: { name: true, slots: true } },
        _count: { select: { users: true } },
      },
      orderBy: { date: "asc" },
      take: 20_000,
    });
    const allowed = new Set<string>(access.isAdmin ? ["*"] : kinds);
    const now = Date.now();
    const rows = [["Date (UTC)", "Session", "Type", "Kind", "Host", "Length (min)", "Signed up", "Slots", "Status"]];
    for (const s of sessions) {
      const kind = kindOf(s.type);
      if (!allowed.has("*") && !allowed.has(kind)) continue;
      const slots = ((s.sessionType?.slots as any[]) || []).reduce((n, slot) => n + (Number(slot?.slots) || 0), 0);
      const endsAt = s.date.getTime() + (s.duration || 30) * 60_000;
      const status = s.ended || endsAt <= now ? "Finished" : s.date.getTime() <= now ? "Running" : "Upcoming";
      rows.push([
        s.date.toISOString().replace("T", " ").slice(0, 16),
        s.name || s.sessionType?.name || "Session",
        s.sessionType?.name || "",
        kind,
        s.owner?.username || "",
        String(s.duration || 30),
        String(s._count.users),
        slots ? String(slots) : "",
        status,
      ]);
    }
    const name = `sessions-${from.toISOString().slice(0, 10)}-to-${to.toISOString().slice(0, 10)}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    return res.status(200).send("\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n"));
  },
});
