import prisma from "@/utils/database";
import { sessionRoute, fail, userIdParam } from "@/lib/sessions/route";
import { getWorkspaceAccess } from "@/lib/sessions/access";
import { getConfig } from "@/utils/configEngine";
import { sessionMinutes } from "@/lib/activity/minutes";

/**
 * Streak and milestones for someone's profile. New in Crewbase.
 * GET → { success, streak, bestStreak, totalMinutes, weekMinutes, milestones, next }
 *
 * - A week counts toward the streak with at least 30 minutes in game (Monday to
 *   Sunday, UTC). This week still counts as "in progress", so the streak doesn't
 *   break on a Monday morning.
 * - Milestones are total hours in game, ever (resets don't take them away).
 * - Weeks covered by an approved inactivity notice don't break a streak.
 * You can see your own; others need View member profiles.
 */
const WEEK_MINUTES = 30;
export const MILESTONES = [10, 25, 50, 100, 250, 500, 1000, 2500];

function weekStart(d: Date) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = (x.getUTCDay() + 6) % 7; // Monday = 0
  x.setUTCDate(x.getUTCDate() - day);
  return x.getTime();
}
const WEEK = 7 * 86400_000;

export default sessionRoute({
  GET: async ({ req, res, workspaceId, userId, access }) => {
    const target = userIdParam(req.query.uid);
    if (target !== userId && !access.isAdmin && !access.permissions.has("view_member_profiles"))
      fail(403, "You can't view this profile");
    const targetAccess = await getWorkspaceAccess(target, workspaceId);
    if (!targetAccess.isMember) fail(404, "That person isn't in this workspace");

    const ws = BigInt(workspaceId);
    const [sessions, notices, activityConfig] = await Promise.all([
      prisma.activitySession.findMany({
        where: { workspaceGroupId: ws, userId: target },
        select: { startTime: true, endTime: true, active: true, idleTime: true },
        take: 50_000,
      }),
      prisma.inactivityNotice.findMany({
        where: { workspaceGroupId: ws, userId: target, approved: true, revoked: { not: true } },
        select: { startTime: true, endTime: true },
      }),
      getConfig("activity", workspaceId).catch(() => null),
    ]);
    const idleEnabled = (activityConfig as any)?.idleTimeEnabled !== false;

    const perWeek = new Map<number, number>();
    let total = 0;
    for (const s of sessions) {
      const m = sessionMinutes(s, { idleEnabled });
      total += m;
      const w = weekStart(s.startTime);
      perWeek.set(w, (perWeek.get(w) || 0) + m);
    }
    const excused = new Set<number>();
    for (const n of notices) {
      const end = (n.endTime || new Date()).getTime();
      for (let w = weekStart(n.startTime); w <= end; w += WEEK) excused.add(w);
    }
    const good = (w: number) => (perWeek.get(w) || 0) >= WEEK_MINUTES;

    const thisWeek = weekStart(new Date());
    // Current streak: count back from this week (or last week, if this week isn't there yet)
    let streak = 0;
    let w = good(thisWeek) ? thisWeek : thisWeek - WEEK;
    for (;;) {
      if (good(w)) streak++;
      else if (!excused.has(w)) break;
      w -= WEEK;
      if (streak > 520 || w < thisWeek - 600 * WEEK) break;
    }
    // Best streak ever
    const weeks = Array.from(perWeek.keys()).filter(good).sort((a, b) => a - b);
    let best = 0;
    let run = 0;
    let prev: number | null = null;
    for (const wk of weeks) {
      if (prev !== null) {
        let gapOk = true;
        for (let g = prev + WEEK; g < wk; g += WEEK) if (!excused.has(g)) gapOk = false;
        run = gapOk ? run + 1 : 1;
      } else run = 1;
      best = Math.max(best, run);
      prev = wk;
    }

    const hours = total / 60;
    const reached = MILESTONES.filter((h) => hours >= h);
    const next = MILESTONES.find((h) => hours < h) ?? null;
    return res.status(200).json({
      success: true,
      streak,
      bestStreak: Math.max(best, streak),
      weekMinutes: Math.round(perWeek.get(thisWeek) || 0),
      weekGoal: WEEK_MINUTES,
      totalMinutes: Math.round(total),
      milestones: reached,
      next: next ? { hours: next, minutesToGo: Math.max(0, Math.round(next * 60 - total)) } : null,
    });
  },
});
