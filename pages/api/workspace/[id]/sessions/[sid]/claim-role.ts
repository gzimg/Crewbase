import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam, userIdParam, intParam, textParam } from "@/lib/sessions/route";
import { can } from "@/lib/sessions/access";
import { findSession, requireMember, slotsOf, nameOf } from "@/lib/sessions/queries";
import { findConflict } from "@/lib/sessions/conflicts";
import { logSession } from "@/lib/sessions/log";

/**
 * Claim or give up a role slot in a session.
 * POST { action: "claim" | "unclaim", roleId, slot, userId?, force? }
 *
 * - Claiming for yourself needs the "claim" permission (or "assign").
 * - Giving a slot to someone else, or removing someone else, needs "assign".
 * - A slot that's already taken can't be claimed.
 * - Someone already in an overlapping session needs `force: true` (new in Crewbase).
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      const sessionId = uuidParam(req.query.sid, "session");
      const action = req.body?.action;
      if (action !== "claim" && action !== "unclaim") fail(400, 'Invalid action. Must be "claim" or "unclaim"');
      const roleId = textParam(req.body?.roleId, "Role", 100);
      const slot = intParam(req.body?.slot, "slot", 0, 500);

      const session = await findSession(workspaceId, sessionId);
      const kind = session.type;
      const slotDef = slotsOf(session.sessionType).find((s) => s.id === roleId);
      if (!slotDef) fail(404, "That role isn't part of this session");
      const maxSlots = Number(slotDef!.slots) > 0 ? Number(slotDef!.slots) : 1;
      if (slot >= maxSlots) fail(400, "That slot doesn't exist");

      const mayAssign = can(access, kind, "assign");
      const mayClaim = can(access, kind, "claim");
      const current = session.users.find((u) => u.roleID === roleId && u.slot === slot);

      if ((session.ended || new Date(session.date).getTime() + (session.duration || 30) * 60_000 <= Date.now()) && !can(access, kind, "edit_concluded")) fail(400, "This session has already ended");

      if (action === "unclaim") {
        if (!current) return res.status(200).json({ success: true });
        const isSelf = current.userid === userId;
        if (!(isSelf ? mayClaim || mayAssign : mayAssign)) fail(403, "You do not have permission to remove this role");

        await prisma.sessionUser.deleteMany({ where: { sessionid: session.id, roleID: roleId, slot } });
        await logSession(session.id, userId, "role_unassigned", {
          targetId: current.userid,
          metadata: { roleName: slotDef!.name || "Unknown role", slot },
        });
        return res.status(200).json({ success: true });
      }

      // claim
      const targetId = req.body?.userId !== undefined && req.body?.userId !== null ? userIdParam(req.body.userId) : userId;
      const isSelf = targetId === userId;
      if (!(isSelf ? mayClaim || mayAssign : mayAssign)) fail(403, "You do not have permission to assign this role");

      const target = await requireMember(workspaceId, targetId);

      if (current) {
        if (current.userid === targetId) return res.status(200).json({ success: true });
        fail(409, "This slot is already taken by someone else");
      }
      if (session.users.some((u) => u.userid === targetId && u.roleID === roleId)) {
        fail(409, `${nameOf(target)} already has this role in this session`);
      }

      // People claiming for themselves must meet the slot's rank requirements
      const groupRoles = Array.isArray(slotDef!.groupRoles) ? slotDef!.groupRoles.map(Number) : [];
      if (groupRoles.length && isSelf && !mayAssign) {
        const [rank, eligibleRole] = await Promise.all([
          prisma.rank.findFirst({ where: { userId: targetId, workspaceGroupId: workspaceId } }),
          prisma.role.findFirst({
            where: { workspaceGroupId: workspaceId, groupRoles: { hasSome: groupRoles }, members: { some: { userid: targetId } } },
            select: { id: true },
          }),
        ]);
        const rankOk = rank ? groupRoles.includes(Number(rank.rankId)) : false;
        if (!rankOk && !eligibleRole) fail(403, "You don't meet the rank requirement for this role");
      }

      if (req.body?.force !== true) {
        const conflict = await findConflict(workspaceId, targetId, session);
        if (conflict) {
          fail(409, `${isSelf ? "You're" : `${nameOf(target)} is`} already in “${conflict.name}” at that time`, { conflict });
        }
      }

      await prisma.sessionUser.create({ data: { userid: targetId, sessionid: session.id, roleID: roleId, slot } });
      await logSession(session.id, userId, "role_assigned", {
        targetId,
        metadata: { roleName: slotDef!.name || "Unknown role", slot },
      });
      return res.status(200).json({ success: true });
    },
  },
  { rateLimit: { max: 10, windowMs: 2000, message: "Too many role changes. Slow down a little." } }
);
