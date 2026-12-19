import crypto from "crypto";
import prisma from "@/utils/database";
import { getRankInGroup, getUniverseFromPlaceId } from "@/utils/roblox";
import { getUsername, getThumbnail } from "@/utils/userinfoEngine";
import { generateSessionTimeMessage } from "@/utils/sessionMessage";

/**
 * Crewbase activity tracking: what the in-game tracker talks to.
 *
 * Works with the new Crewbase tracker and with older Firefli trackers already
 * in people's games, so nobody has to reinstall anything.
 *
 * Idle time is stored in minutes (the tracker counts minutes away).
 */

export type TrackerWorkspace = {
  groupId: bigint;
  minRank: number;
  idleEnabled: boolean;
};

/**
 * Find the workspace an activity key belongs to. Only the workspace's activity
 * settings are searched. (Firefli searched every setting in the database for any
 * "key" field, which was slow and could match the wrong kind of setting.)
 */
export async function workspaceForKey(key: unknown): Promise<TrackerWorkspace | null> {
  if (typeof key !== "string" || key.length < 16 || key.length > 200) return null;
  const row = await prisma.config.findFirst({
    where: { key: "activity", value: { path: ["key"], equals: key } },
    select: { workspaceGroupId: true, value: true },
  });
  if (!row) return null;
  const v: any = row.value || {};
  return {
    groupId: row.workspaceGroupId,
    minRank: Number(v.role) || 0,
    idleEnabled: v.idleTimeEnabled ?? true,
  };
}

export function validUserId(v: unknown): bigint | null {
  const s = typeof v === "number" ? String(Math.trunc(v)) : typeof v === "string" ? v : "";
  return /^\d{1,20}$/.test(s) && s !== "0" ? BigInt(s) : null;
}

/** Clamp a number from the game into a sane range. */
function clampInt(v: unknown, max: number): number | null {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(max, Math.round(n)));
}

/** Rank check. Returns true when this person should be tracked. */
export async function meetsMinRank(ws: TrackerWorkspace, userId: bigint): Promise<boolean> {
  if (!ws.minRank) return true;
  const rank = await getRankInGroup(Number(ws.groupId), Number(userId)).catch(() => null);
  return !!rank && rank >= ws.minRank;
}

async function rememberUser(userId: bigint) {
  try {
    const username = await getUsername(userId);
    await prisma.user.upsert({
      where: { userid: userId },
      update: { ...(username && username !== "Unknown User" ? { username } : {}), picture: getThumbnail(userId) },
      create: { userid: userId, ...(username && username !== "Unknown User" ? { username } : {}), picture: getThumbnail(userId) },
    });
  } catch (e) {
    console.error("[activity] couldn't save user", String(userId), e);
  }
}

export type StartResult = "started" | "already_active" | "below_rank";

export async function startSession(ws: TrackerWorkspace, userId: bigint, placeId?: unknown): Promise<StartResult> {
  if (!(await meetsMinRank(ws, userId))) return "below_rank";

  const existing = await prisma.activitySession.findFirst({
    where: { userId, active: true, workspaceGroupId: ws.groupId },
    select: { id: true },
  });
  if (existing) return "already_active";

  await rememberUser(userId);

  let gameName: string | null = null;
  let universeId: bigint | null = null;
  const place = validUserId(placeId); // same shape: a positive integer
  if (place) {
    const info = await getUniverseFromPlaceId(Number(place)).catch(() => null);
    if (info) {
      gameName = info.name;
      universeId = BigInt(info.universeId);
    }
  }

  const now = new Date();
  await prisma.activitySession.create({
    data: {
      id: crypto.randomUUID(),
      userId,
      active: true,
      startTime: now,
      universeId,
      sessionMessage: generateSessionTimeMessage(gameName, now),
      workspaceGroupId: ws.groupId,
    },
  });
  return "started";
}

export type EndResult = "ended" | "updated_recent" | "not_found";

/**
 * End someone's open session. Idle minutes can't be more than the session's
 * length, and message counts are capped, so a broken game script can't add
 * nonsense numbers.
 */
export async function endSession(ws: TrackerWorkspace, userId: bigint, idleTime?: unknown, messages?: unknown): Promise<EndResult> {
  const now = new Date();
  const session = await prisma.activitySession.findFirst({
    where: { userId, active: true, workspaceGroupId: ws.groupId },
    orderBy: { startTime: "desc" },
  });

  const target =
    session ||
    // The game may send the end twice (shutdown plus player leaving); update the one we just ended
    (await prisma.activitySession.findFirst({
      where: { userId, active: false, workspaceGroupId: ws.groupId, endTime: { gte: new Date(now.getTime() - 60_000) } },
      orderBy: { endTime: "desc" },
    }));
  if (!target) return "not_found";

  const end = session ? now : target.endTime || now;
  const lengthMinutes = Math.max(0, Math.ceil((end.getTime() - target.startTime.getTime()) / 60_000));
  const idle = clampInt(idleTime, lengthMinutes);
  const msgs = clampInt(messages, 100_000);

  await prisma.activitySession.update({
    where: { id: target.id },
    data: {
      ...(session ? { endTime: now, active: false } : {}),
      ...(idle !== null ? { idleTime: BigInt(idle) } : {}),
      ...(msgs !== null ? { messages: msgs } : {}),
    },
  });
  return session ? "ended" : "updated_recent";
}
