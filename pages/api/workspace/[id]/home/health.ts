import prisma from "@/utils/database";
import { sessionRoute } from "@/lib/sessions/route";
import { getConfig } from "@/utils/configEngine";

/**
 * Workspace health, for the home page widget. New in Crewbase.
 * GET → { success, tiles: [...] }
 * Each tile is only included if you're allowed to see that part of the workspace.
 */
type Tile = { key: string; label: string; value: string; detail: string; tone: "good" | "warn" | "bad" | "neutral"; href: string };

function weekStartUTC() {
  const d = new Date();
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x;
}

export default sessionRoute({
  GET: async ({ res, workspaceId, access }) => {
    const has = (p: string) => access.isAdmin || access.permissions.has(p);
    const ws = BigInt(workspaceId);
    const base = `/workspace/${workspaceId}`;
    const tiles: Tile[] = [];
    const now = new Date();

    const jobs: Promise<void>[] = [];

    if (has("view_activity")) {
      jobs.push(
        (async () => {
          const since = weekStartUTC();
          const [staff, active] = await Promise.all([
            prisma.user.count({ where: { roles: { some: { workspaceGroupId: workspaceId } } } }),
            prisma.activitySession.findMany({ where: { workspaceGroupId: ws, startTime: { gte: since } }, distinct: ["userId"], select: { userId: true } }),
          ]);
          const pct = staff ? Math.round((active.length / staff) * 100) : 0;
          tiles.push({
            key: "active",
            label: "Active this week",
            value: `${pct}%`,
            detail: `${active.length} of ${staff} staff`,
            tone: pct >= 60 ? "good" : pct >= 30 ? "warn" : "bad",
            href: `${base}/leaderboard`,
          });
        })()
      );
    }

    if (has("approve_notices") || has("manage_notices")) {
      jobs.push(
        (async () => {
          const waiting = await prisma.inactivityNotice.count({ where: { workspaceGroupId: ws, reviewed: false, revoked: { not: true } } });
          tiles.push({
            key: "notices",
            label: "Notices to review",
            value: String(waiting),
            detail: waiting ? "Waiting for a decision" : "All caught up",
            tone: waiting > 5 ? "bad" : waiting ? "warn" : "good",
            href: `${base}/notices`,
          });
        })()
      );
    }

    if (has("view_moderation")) {
      jobs.push(
        (async () => {
          const moderation = (await getConfig("moderation", workspaceId).catch(() => null)) as any;
          if (!moderation?.enabled) return;
          const open = await prisma.moderationCase.count({ where: { workspaceGroupId: ws, status: "open" } });
          tiles.push({
            key: "cases",
            label: "Open cases",
            value: String(open),
            detail: open ? "Still to be resolved" : "Nothing open",
            tone: open > 10 ? "bad" : open ? "warn" : "good",
            href: `${base}/moderation`,
          });
        })()
      );
    }

    // Upcoming sessions with free slots: anyone who can see sessions
    if (access.isAdmin || Array.from(access.permissions).some((p) => p.startsWith("sessions_") && p.endsWith("_see"))) {
      jobs.push(
        (async () => {
          const upcoming = await prisma.session.findMany({
            where: { sessionType: { workspaceGroupId: workspaceId }, date: { gte: now, lte: new Date(now.getTime() + 7 * 86400_000) }, ended: null },
            select: { id: true, sessionType: { select: { slots: true } }, _count: { select: { users: true } } },
            take: 500,
          });
          let short = 0;
          for (const s of upcoming) {
            const total = ((s.sessionType?.slots as any[]) || []).reduce((n, slot) => n + (Number(slot?.slots) || 0), 0);
            if (total && s._count.users < total) short++;
          }
          tiles.push({
            key: "sessions",
            label: "Sessions needing people",
            value: String(short),
            detail: upcoming.length ? `of ${upcoming.length} in the next 7 days` : "Nothing scheduled this week",
            tone: !upcoming.length ? "neutral" : short === 0 ? "good" : short > upcoming.length / 2 ? "bad" : "warn",
            href: `${base}/sessions`,
          });
        })()
      );
    }

    await Promise.all(jobs);
    const order = ["active", "sessions", "notices", "cases"];
    tiles.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    res.setHeader("Cache-Control", "private, max-age=60");
    return res.status(200).json({ success: true, tiles });
  },
});
