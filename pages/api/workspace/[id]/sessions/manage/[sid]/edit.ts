import prisma from "@/utils/database";
import { z } from "zod/v4";
import { sessionRoute, fail, uuidParam, textParam } from "@/lib/sessions/route";
import { canAny } from "@/lib/sessions/access";
import { findSessionType } from "@/lib/sessions/queries";
import { audit } from "@/lib/sessions/log";
import { sessionTypeStatusSchema, sessionTypeSlotSchema } from "@/utils/jsonValidation";

/**
 * Edit a session type. [sid] is the session type's ID.
 * POST { name, permissions: roleId[], statues[], slots[], gameId? } → { success }
 * Only roles from this workspace can be made hosting roles. (Firefli let a session
 * type from another workspace be moved into this one.)
 */
export default sessionRoute({
  POST: async ({ req, res, workspaceId, userId, access }) => {
    if (!canAny(access, "manage")) fail(403, "You don't have permission to edit sessions");
    const body = req.body || {};
    const sessionType = await findSessionType(workspaceId, uuidParam(req.query.sid, "session type"));
    const name = textParam(body.name, "Name", 100);

    const slots = z.array(sessionTypeSlotSchema).max(50).safeParse(body.slots);
    if (!slots.success) fail(400, "Invalid roles");
    const statues = z.array(sessionTypeStatusSchema).max(20).safeParse(body.statues || []);
    if (!statues.success) fail(400, "Invalid statuses");
    if (!Array.isArray(body.permissions)) fail(400, "Missing hosting roles");

    const requested = body.permissions.map((r: unknown) => uuidParam(r, "role"));
    const roles = requested.length
      ? await prisma.role.findMany({ where: { id: { in: requested }, workspaceGroupId: workspaceId }, select: { id: true } })
      : [];
    if (roles.length !== new Set(requested).size) fail(400, "One of those roles isn't part of this workspace");

    let gameId: bigint | null | undefined = undefined;
    if (body.gameId !== undefined) {
      const g = body.gameId ? String(body.gameId) : "";
      if (g && !/^\d{1,20}$/.test(g)) fail(400, "Invalid game ID");
      gameId = g ? BigInt(g) : null;
    }

    await prisma.sessionType.update({
      where: { id: sessionType.id },
      data: {
        name,
        ...(gameId !== undefined ? { gameId } : {}),
        statues: statues.data as any,
        slots: slots.data as any,
        hostingRoles: { set: roles.map((r) => ({ id: r.id })) },
      },
    });
    await audit(workspaceId, userId, "session.type.edit", `sessionType:${sessionType.id}`, { name });
    return res.status(200).json({ success: true });
  },
});
