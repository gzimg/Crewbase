import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam, textParam, intParam } from "@/lib/sessions/route";
import { can, kindOf, SESSION_KINDS } from "@/lib/sessions/access";
import { findSessionType, SESSION_INCLUDE, toJson } from "@/lib/sessions/queries";
import { logSession, audit } from "@/lib/sessions/log";

/**
 * Create a one-off session.
 * POST { sessionTypeId, name, type, date: "YYYY-MM-DD", time: "HH:MM", timezoneOffset, duration? }
 * → { success, session }
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      const body = req.body || {};
      const type = String(body.type || "");
      if (!(SESSION_KINDS as readonly string[]).includes(type)) fail(400, "Invalid session type");
      if (!can(access, type, "unscheduled")) fail(403, `You don't have permission to create one-off ${type} sessions`);

      const name = textParam(body.name, "Name", 100);
      const sessionType = await findSessionType(workspaceId, uuidParam(body.sessionTypeId, "session type"));
      if (!sessionType.allowUnscheduled) fail(400, "This session type doesn't allow one-off sessions");

      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.date)) || !/^\d{2}:\d{2}$/.test(String(body.time))) fail(400, "Invalid date or time");
      const offset = body.timezoneOffset === undefined ? 0 : intParam(body.timezoneOffset, "timezone", -14 * 60, 14 * 60);
      const when = new Date(new Date(`${body.date}T${body.time}:00Z`).getTime() + offset * 60_000);
      if (isNaN(when.getTime())) fail(400, "Invalid date or time");
      if (when.getTime() < Date.now() - 24 * 3600_000) fail(400, "That date is in the past");
      const duration = body.duration === undefined ? 30 : intParam(body.duration, "duration", 5, 24 * 60);

      const session = await prisma.session.create({
        data: { name, type: kindOf(type), date: when, duration, sessionTypeId: sessionType.id, scheduleId: null },
        include: SESSION_INCLUDE,
      });

      await logSession(session.id, userId, "session_created", {
        metadata: { sessionType: sessionType.name, sessionName: name, type, creationType: "unscheduled", date: when.toISOString() },
      });
      await audit(workspaceId, userId, "session.create.unscheduled", `session:${session.id}`, { id: session.id, sessionType: sessionType.name });

      return res.status(200).json({ success: true, session: toJson(session) });
    },
  },
  { rateLimit: { max: 5, windowMs: 40_000, message: "You're creating sessions too quickly. Please wait a moment." } }
);
