import prisma from "@/utils/database";
import { z } from "zod/v4";
import { sessionRoute, fail, textParam, intParam } from "@/lib/sessions/route";
import { canAny } from "@/lib/sessions/access";
import { toJson } from "@/lib/sessions/queries";
import { audit } from "@/lib/sessions/log";
import { sessionTypeStatusSchema, sessionTypeSlotSchema } from "@/utils/jsonValidation";

/**
 * Create a session type (the template sessions are made from).
 * POST { name, description?, gameId?, slots[], statues?[], schedule? { enabled, days, hours, minutes, allowUnscheduled } }
 * → { success, session }   (the new session type, named "session" for the screens)
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      if (!canAny(access, "scheduled") && !canAny(access, "unscheduled")) fail(403, "You don't have permission to create sessions");
      const body = req.body || {};
      const name = textParam(body.name, "Name", 100);
      const description = textParam(body.description, "Description", 2000, false) || null;

      const slots = z.array(sessionTypeSlotSchema).max(50).safeParse(body.slots);
      if (!slots.success) fail(400, "Invalid roles");
      if (!slots.data!.some((s) => s.hostRole === "primary")) fail(400, "Add at least one host role");
      const statues = body.statues === undefined ? [] : z.array(sessionTypeStatusSchema).max(20).safeParse(body.statues);
      if (!Array.isArray(statues) && !statues.success) fail(400, "Invalid statuses");

      const gameId = body.gameId ? String(body.gameId) : "";
      if (gameId && !/^\d{1,20}$/.test(gameId)) fail(400, "Invalid game ID");

      const s = body.schedule || {};
      const schedule =
        s.enabled && Array.isArray(s.days) && s.days.length
          ? {
              create: [
                {
                  Days: Array.from(new Set<number>(s.days.map((d: unknown) => intParam(d, "day", 0, 6)))),
                  Hour: intParam(s.hours, "hour", 0, 23),
                  Minute: intParam(s.minutes, "minute", 0, 59),
                },
              ],
            }
          : undefined;

      const count = await prisma.sessionType.count({ where: { workspaceGroupId: workspaceId } });
      if (count >= 500) fail(400, "This workspace has too many session types. Delete some old ones first.");

      const sessionType = await prisma.sessionType.create({
        data: {
          workspaceGroupId: workspaceId,
          name,
          description,
          gameId: gameId ? BigInt(gameId) : null,
          allowUnscheduled: !!s.allowUnscheduled,
          statues: (Array.isArray(statues) ? statues : statues.data) as any,
          slots: slots.data as any,
          ...(schedule ? { schedule } : {}),
        },
        include: { schedule: true },
      });
      await audit(workspaceId, userId, "session.type.create", `sessionType:${sessionType.id}`, { name });
      return res.status(200).json({ success: true, session: toJson(sessionType) });
    },
  },
  { rateLimit: { max: 3, windowMs: 60_000, message: "Please wait a moment before creating another session type." } }
);
