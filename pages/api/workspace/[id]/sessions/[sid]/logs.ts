import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam, userIdParam, textParam } from "@/lib/sessions/route";
import { can } from "@/lib/sessions/access";
import { findSession, PUBLIC_USER, toJson } from "@/lib/sessions/queries";
import { SERVER_LOGGED } from "@/lib/sessions/log";

/**
 * A session's history.
 * GET  → { success, logs }    (needs permission to see this kind of session)
 * POST → { success, log }     (extra notes for the history, e.g. from integrations)
 *
 * Claims, hosts, tags and notes are now recorded by the server itself, so the
 * history can't be faked. Older pages that still send those actions are ignored.
 */
const LOG_INCLUDE = { actor: { select: PUBLIC_USER }, target: { select: PUBLIC_USER } } as const;

export default sessionRoute(
  {
    GET: async ({ req, res, workspaceId, access }) => {
      const session = await findSession(workspaceId, uuidParam(req.query.sid, "session"));
      if (!can(access, session.type, "see")) fail(403, "You can't see this session");
      const logs = await prisma.sessionLog.findMany({
        where: { sessionId: session.id },
        include: LOG_INCLUDE,
        orderBy: { createdAt: "desc" },
        take: 500,
      });
      return res.status(200).json({ success: true, logs: toJson(logs) });
    },

    POST: async ({ req, res, workspaceId, userId, access }) => {
      const session = await findSession(workspaceId, uuidParam(req.query.sid, "session"));
      const action = textParam(req.body?.action, "Action", 64);
      if (!/^[a-z_]+$/.test(action)) fail(400, "Invalid action");

      if (SERVER_LOGGED.includes(action)) {
        // Already recorded by the server when it happened
        return res.status(200).json({ success: true, log: null });
      }
      if (!can(access, session.type, "manage") && !can(access, session.type, "assign")) {
        fail(403, "You can't add to this session's history");
      }

      const metadata = req.body?.metadata && typeof req.body.metadata === "object" ? req.body.metadata : {};
      if (JSON.stringify(metadata).length > 10_000) fail(400, "Metadata too large");
      const targetId = req.body?.targetId ? userIdParam(req.body.targetId, "target") : null;

      const log = await prisma.sessionLog.create({
        data: { sessionId: session.id, actorId: userId, targetId, action, metadata },
        include: LOG_INCLUDE,
      });
      return res.status(200).json({ success: true, log: toJson(log) });
    },
  },
  { rateLimit: { max: 30, windowMs: 60_000 } }
);
