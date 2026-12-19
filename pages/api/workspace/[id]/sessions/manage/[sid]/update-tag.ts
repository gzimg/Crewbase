import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam } from "@/lib/sessions/route";
import { can, kindOf } from "@/lib/sessions/access";
import { findSession, SESSION_INCLUDE, toJson } from "@/lib/sessions/queries";
import { logSession, audit } from "@/lib/sessions/log";

/**
 * Set or clear a session's tag.
 * POST or DELETE { sessionId, sessionTagId? } → { success, session }
 * (The [sid] in the URL is the schedule; the session comes from the body, as the screens send it.)
 */
async function setTag({ req, res, workspaceId, userId, access }: any) {
  const session = await findSession(workspaceId, uuidParam(req.body?.sessionId, "session"));
  if (!can(access, session.type, "assign_tag")) fail(403, "You don't have permission to tag this kind of session");

  const tagId: string | null = req.method === "DELETE" || !req.body?.sessionTagId ? null : uuidParam(req.body.sessionTagId, "tag");
  let tagName: string | null = null;
  if (tagId) {
    const tag = await prisma.sessionTag.findFirst({ where: { id: tagId, workspaceGroupId: workspaceId } });
    if (!tag) fail(404, "Tag not found");
    if (tag!.allowedTypes.length && !tag!.allowedTypes.includes(kindOf(session.type))) {
      fail(400, "This tag isn't available for this kind of session");
    }
    tagName = tag!.name;
  }

  const updated = await prisma.session.update({
    where: { id: session.id },
    data: { sessionTagId: tagId },
    include: SESSION_INCLUDE,
  });

  const oldTag = session.sessionTag ? { id: session.sessionTagId, name: session.sessionTag.name } : null;
  const newTag = tagId ? { id: tagId, name: tagName } : null;
  await logSession(session.id, userId, tagId ? "tag_assigned" : "tag_removed", {
    metadata: { oldTag, newTag, sessionType: session.sessionType.name },
  });
  await audit(workspaceId, userId, tagId ? "session.tag.assign" : "session.tag.remove", `session:${session.id}`, {
    sessionId: session.id,
    oldTag: oldTag?.name || null,
    newTag: tagName,
  });

  return res.status(200).json({ success: true, session: toJson(updated) });
}

export default sessionRoute({ POST: setTag, DELETE: setTag });
