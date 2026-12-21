import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam, userIdParam } from "@/lib/sessions/route";
import { can } from "@/lib/sessions/access";
import { findSession, requireMember, nameOf } from "@/lib/sessions/queries";
import { findConflict } from "@/lib/sessions/conflicts";
import { logSession } from "@/lib/sessions/log";

/**
 * Set or clear a session's host.
 * PUT { ownerId: string | null, force? }
 *
 * - Hosting yourself needs "claim" (or "assign"), but only if nobody else is
 *   hosting already. Replacing another host needs "assign". (Firefli let anyone
 *   with "claim" take over someone else's session.)
 * - Removing yourself needs "claim"; removing someone else needs "assign".
 */
export default sessionRoute(
  {
    PUT: async ({ req, res, workspaceId, userId, access }) => {
      const sessionId = uuidParam(req.query.sid, "session");
      const session = await findSession(workspaceId, sessionId);
      const kind = session.type;
      const mayAssign = can(access, kind, "assign");
      const mayClaim = can(access, kind, "claim");
      if ((session.ended || new Date(session.date).getTime() + (session.duration || 30) * 60_000 <= Date.now()) && !can(access, kind, "edit_concluded")) fail(400, "This session has already ended");

      const raw = req.body?.ownerId;
      const newHost = raw === null || raw === undefined || raw === "" ? null : userIdParam(raw, "host");
      const oldHost = session.ownerId;

      if (newHost === oldHost) return res.status(200).json({ success: true });

      if (newHost === null) {
        const removingSelf = oldHost === userId;
        if (!(removingSelf ? mayClaim || mayAssign : mayAssign)) fail(403, "You do not have permission to remove this host");
      } else {
        const hostingSelf = newHost === userId;
        const replacingSomeone = oldHost !== null && oldHost !== userId;
        if (replacingSomeone && !mayAssign) fail(403, "Someone else is already hosting this session");
        if (!(hostingSelf ? mayClaim || mayAssign : mayAssign)) fail(403, "You do not have permission to assign this host");

        const host = await requireMember(workspaceId, newHost);
        if (req.body?.force !== true) {
          const conflict = await findConflict(workspaceId, newHost, session);
          if (conflict) fail(409, `${hostingSelf ? "You're" : `${nameOf(host)} is`} already in “${conflict.name}” at that time`, { conflict });
        }
      }

      await prisma.session.update({ where: { id: session.id }, data: { ownerId: newHost } });
      await logSession(session.id, userId, newHost ? "host_assigned" : "host_unassigned", {
        targetId: newHost ?? oldHost ?? null,
      });
      return res.status(200).json({ success: true });
    },
  },
  { rateLimit: { max: 20, windowMs: 60_000, message: "Too many host changes. Please wait a moment." } }
);
