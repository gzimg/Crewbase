import prisma from "@/utils/database";
import { sessionRoute, fail } from "@/lib/sessions/route";
import type { WorkspaceAccess } from "@/lib/sessions/access";
import { LIMITS, expiryError, robloxIdError, textError } from "@/lib/moderation/validate";

/**
 * Game bans. Rewritten for Crewbase.
 * GET  ?userId= → { success, data: { isBanned, userId, ban } }   needs View moderation
 * POST { userId, username?, reason, isPermanent?, expiresAt? | duration?, caseId? } → 201
 *                                                                 needs Execute punishments
 * Fixes from Firefli: checking a ban needed no login at all; it also reported people's
 * Crewbase account suspensions (and the private reason) as game bans; and passing a
 * case ID from another workspace closed that other workspace's case.
 */
const has = (a: WorkspaceAccess, p: string) => a.isAdmin || a.permissions.has(p);
const json = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x)));

export default sessionRoute(
  {
    GET: async ({ req, res, workspaceId, access }) => {
      if (!has(access, "view_moderation")) fail(403, "You can't view moderation");
      const idErr = robloxIdError(req.query.userId);
      if (idErr) fail(400, idErr);
      const target = BigInt(String(req.query.userId));
      const ban = await prisma.playerBan.findFirst({
        where: {
          workspaceGroupId: BigInt(workspaceId),
          userId: target,
          active: true,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        orderBy: { createdAt: "desc" },
      });
      return res.status(200).json({
        success: true,
        data: {
          isBanned: !!ban,
          userId: String(target),
          ban: ban
            ? { id: ban.id, reason: ban.reason, bannedAt: ban.createdAt, expiresAt: ban.expiresAt, isPermanent: !ban.expiresAt, duration: ban.duration }
            : null,
        },
      });
    },

    POST: async ({ req, res, workspaceId, userId, access }) => {
      if (!has(access, "execute_punishments")) fail(403, "You can't carry out punishments");
      const { userId: target, username, reason, duration, expiresAt, isPermanent = false, caseId } = req.body || {};

      const err =
        robloxIdError(target) ||
        (typeof reason !== "string" || !reason.trim() ? "A ban needs a reason" : null) ||
        textError(reason, "The reason", LIMITS.reason) ||
        textError(username, "The username", 50) ||
        (typeof isPermanent !== "boolean" ? "Permanent must be yes or no" : null);
      if (err) fail(400, err);

      let end: Date | null = null;
      if (!isPermanent) {
        if (expiresAt) {
          const e = expiryError(expiresAt);
          if (e) fail(400, e === "A temporary ban has to end in the future" ? "This ban's end date has already passed. Change it on the case first." : e);
          end = new Date(expiresAt);
        } else if (duration !== undefined && duration !== null && duration !== "") {
          const secs = Number(duration);
          if (!Number.isFinite(secs) || secs < 60 || secs > 10 * 365 * 86400) fail(400, "A temporary ban must last between 1 minute and 10 years");
          end = new Date(Date.now() + secs * 1000);
        } else {
          fail(400, "Choose when the ban ends, or make it permanent");
        }
      }
      const secondsLeft = end ? Math.max(0, Math.floor((end.getTime() - Date.now()) / 1000)) : null;

      let linkedCase: { id: string; action: string | null } | null = null;
      if (caseId) {
        linkedCase = await prisma.moderationCase.findFirst({
          where: { id: String(caseId), workspaceGroupId: BigInt(workspaceId) },
          select: { id: true, action: true },
        });
        if (!linkedCase) fail(404, "That case isn't in this workspace");
      }

      const targetId = BigInt(String(target));
      const ban = await prisma.$transaction(async (tx) => {
        const created = await tx.playerBan.create({
          data: { workspaceGroupId: BigInt(workspaceId), userId: targetId, reason: reason.trim(), bannedById: userId, active: true, duration: secondsLeft, expiresAt: end },
        });
        if (linkedCase) {
          await tx.moderationCase.update({
            where: { id: linkedCase.id },
            data: {
              status: "resolved",
              action: linkedCase.action || (isPermanent ? "perm_ban" : "temp_ban"),
              resolvedAt: new Date(),
              resolvedBy: userId,
              isPermanent,
              expiresAt: end,
              banDuration: secondsLeft,
            },
          });
        }
        await tx.moderationLog.create({
          data: {
            workspaceGroupId: BigInt(workspaceId),
            actionBy: userId,
            action: "ban_executed",
            targetUser: targetId,
            targetUsername: typeof username === "string" ? username : null,
            caseId: linkedCase?.id ?? null,
            details: { banId: created.id, reason: reason.trim(), duration: secondsLeft, isPermanent, expiresAt: end },
          },
        });
        return created;
      });

      return res.status(201).json({
        success: true,
        data: {
          ban: json(ban),
          message: isPermanent ? "Banned permanently" : `Banned until ${end!.toUTCString()}`,
        },
      });
    },
  },
  { rateLimit: { max: 30, windowMs: 60_000 } }
);
