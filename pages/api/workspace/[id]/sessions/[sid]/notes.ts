import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam, textParam } from "@/lib/sessions/route";
import { can } from "@/lib/sessions/access";
import { findSession, PUBLIC_USER, toJson } from "@/lib/sessions/queries";
import { logSession } from "@/lib/sessions/log";

/**
 * Notes on a session.
 * GET  → { success, notes }  (anyone who can see this kind of session)
 * POST { content } → { success, note }  (needs the "notes" permission)
 */
const AUTHOR = { author: { select: PUBLIC_USER } } as const;

export default sessionRoute(
  {
    GET: async ({ req, res, workspaceId, access }) => {
      const session = await findSession(workspaceId, uuidParam(req.query.sid, "session"));
      if (!can(access, session.type, "see")) fail(403, "You can't see this session");
      const notes = await prisma.sessionNote.findMany({
        where: { sessionId: session.id },
        include: AUTHOR,
        orderBy: { createdAt: "desc" },
      });
      return res.status(200).json({ success: true, notes: toJson(notes) });
    },

    POST: async ({ req, res, workspaceId, userId, access }) => {
      const session = await findSession(workspaceId, uuidParam(req.query.sid, "session"));
      if (!can(access, session.type, "notes")) fail(403, "You do not have permission to add notes to this session");
      const content = textParam(req.body?.content, "Note content", 4000);

      const note = await prisma.sessionNote.create({
        data: { sessionId: session.id, authorId: userId, content },
        include: AUTHOR,
      });
      await logSession(session.id, userId, "note_added", { metadata: { noteId: note.id } });
      return res.status(200).json({ success: true, note: toJson(note) });
    },
  },
  { rateLimit: { max: 15, windowMs: 60_000, message: "Too many notes. Please wait a moment before adding more." } }
);
