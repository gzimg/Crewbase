import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam } from "@/lib/sessions/route";
import { can } from "@/lib/sessions/access";
import { findSession } from "@/lib/sessions/queries";
import { logSession } from "@/lib/sessions/log";

/**
 * End a session now. DELETE → { success }
 * The host can end their own session; people who manage this kind of session can end any.
 * (Firefli crashed here for people without a role, and only checked their first role.)
 */
export default sessionRoute({
  DELETE: async ({ req, res, workspaceId, userId, access }) => {
    const session = await findSession(workspaceId, uuidParam(req.query.sid, "session"));
    const isHost = session.ownerId === userId;
    if (!isHost && !can(access, session.type, "manage")) fail(403, "Only the host or a session manager can end this session");
    if (session.ended) return res.status(200).json({ success: true });

    await prisma.session.update({ where: { id: session.id }, data: { ended: new Date() } });
    await logSession(session.id, userId, "session_ended");
    return res.status(200).json({ success: true });
  },
});
