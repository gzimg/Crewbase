import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam } from "@/lib/sessions/route";
import { can } from "@/lib/sessions/access";
import { findSession } from "@/lib/sessions/queries";
import { logSession } from "@/lib/sessions/log";

/**
 * Delete a session note. DELETE → { success }
 * You can delete your own notes. People who manage this kind of session can delete any note.
 */
export default sessionRoute({
  DELETE: async ({ req, res, workspaceId, userId, access }) => {
    const session = await findSession(workspaceId, uuidParam(req.query.sid, "session"));
    const noteId = uuidParam(req.query.noteId, "note");
    const note = await prisma.sessionNote.findFirst({ where: { id: noteId, sessionId: session.id } });
    if (!note) fail(404, "Note not found");

    const isAuthor = note!.authorId === userId;
    if (!isAuthor && !can(access, session.type, "manage")) fail(403, "You can only delete your own notes");

    await prisma.sessionNote.delete({ where: { id: note!.id } });
    await logSession(session.id, userId, "note_deleted", { targetId: note!.authorId, metadata: { noteId: note!.id } });
    return res.status(200).json({ success: true });
  },
});
