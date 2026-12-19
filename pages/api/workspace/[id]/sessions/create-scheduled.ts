import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam, textParam, intParam } from "@/lib/sessions/route";
import { can, kindOf, SESSION_KINDS } from "@/lib/sessions/access";
import { findSessionType, SESSION_INCLUDE, toJson } from "@/lib/sessions/queries";
import { audit } from "@/lib/sessions/log";

/**
 * Create a repeating session pattern and its sessions for the next year.
 * POST {
 *   sessionTypeId, name, type, timezoneOffset, duration?,
 *   schedule: { days: number[] (0 = Sunday, in your timezone), frequency?: "weekly" | "biweekly" | "monthly",
 *               times?: { hours, minutes }[]  or  hours, minutes }
 * } → { success, sessionsCreated, sessions }
 */
const WEEK = 7 * 24 * 3600_000;
const STEP: Record<string, { weeks: number; count: number }> = {
  weekly: { weeks: 1, count: 52 },
  biweekly: { weeks: 2, count: 26 },
  monthly: { weeks: 4, count: 13 },
};

export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      const body = req.body || {};
      const type = String(body.type || "");
      if (!(SESSION_KINDS as readonly string[]).includes(type)) fail(400, "Invalid session type");
      if (!can(access, type, "scheduled")) fail(403, `You don't have permission to create scheduled ${type} sessions`);

      const name = textParam(body.name, "Name", 100);
      const sessionType = await findSessionType(workspaceId, uuidParam(body.sessionTypeId, "session type"));
      const schedule = body.schedule || {};
      const offset = body.timezoneOffset === undefined ? 0 : intParam(body.timezoneOffset, "timezone", -14 * 60, 14 * 60);
      const duration = body.duration === undefined ? 30 : intParam(body.duration, "duration", 5, 24 * 60);
      const step = STEP[schedule.frequency] || STEP.weekly;

      const rawDays = Array.isArray(schedule.days) ? schedule.days : schedule.days !== undefined ? [schedule.days] : [];
      const days = Array.from(new Set<number>(rawDays.map((d: unknown) => intParam(d, "day", 0, 6))));
      if (!days.length) fail(400, "Pick at least one day");

      const rawTimes = Array.isArray(schedule.times) && schedule.times.length ? schedule.times : [{ hours: schedule.hours, minutes: schedule.minutes }];
      const times = rawTimes.map((t: any) => ({ hours: intParam(t?.hours, "hour", 0, 23), minutes: intParam(t?.minutes, "minute", 0, 59) }));
      if (times.length > 12) fail(400, "Too many times");

      // Work in the creator's own timezone: "local" = UTC shifted by their offset
      const now = Date.now();
      const localNow = new Date(now - offset * 60_000);
      const localMidnight = Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate());
      const until = now + 366 * 24 * 3600_000;

      const created: { date: Date; scheduleId: string }[] = [];
      const rows: any[] = [];
      for (const t of times) {
        const pattern = await prisma.schedule.create({
          data: { Days: days, Hour: t.hours, Minute: t.minutes, sessionTypeId: sessionType.id },
        });
        for (const day of days) {
          const ahead = (day - localNow.getUTCDay() + 7) % 7;
          let first = localMidnight + ahead * 24 * 3600_000 + (t.hours * 60 + t.minutes) * 60_000 + offset * 60_000;
          if (first < now) first += 7 * 24 * 3600_000;
          for (let i = 0; i < step.count; i++) {
            const at = first + i * step.weeks * WEEK;
            if (at > until) break;
            rows.push({ date: new Date(at), sessionTypeId: sessionType.id, scheduleId: pattern.id, name, type: kindOf(type), duration });
            created.push({ date: new Date(at), scheduleId: pattern.id });
          }
        }
      }
      if (!rows.length) fail(400, "No session dates found for that schedule");

      await prisma.session.createMany({ data: rows });
      const sessions = await prisma.session.findMany({
        where: { scheduleId: { in: Array.from(new Set(created.map((c) => c.scheduleId))) } },
        include: SESSION_INCLUDE,
        orderBy: { date: "asc" },
      });

      await prisma.sessionLog.createMany({
        data: sessions.map((s) => ({
          sessionId: s.id,
          actorId: userId,
          action: "session_created",
          metadata: { sessionType: sessionType.name, sessionName: name, type, creationType: "scheduled", frequency: schedule.frequency || "weekly", date: s.date.toISOString(), scheduleId: s.scheduleId },
        })),
      });
      await audit(workspaceId, userId, "session.create.scheduled", `session_bulk:${sessionType.id}`, { count: sessions.length, sessionType: sessionType.name });

      return res.status(200).json({ success: true, sessionsCreated: rows.length, sessions: toJson(sessions) });
    },
  },
  { rateLimit: { max: 20, windowMs: 60_000, message: "You're creating sessions too quickly. Please wait a moment." } }
);
