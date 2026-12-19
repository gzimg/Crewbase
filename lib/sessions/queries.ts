import prisma from "@/utils/database";
import { fail } from "./route";

/**
 * Shared lookups for sessions. Every lookup is scoped to the workspace in the
 * URL, so an ID from another workspace is treated as "not found".
 */

/** The only user fields the sessions screens need. Never send birthdays or ban details. */
export const PUBLIC_USER = { userid: true, username: true, displayName: true, picture: true } as const;

/** What the sessions screens expect on each session. */
export const SESSION_INCLUDE = {
  owner: { select: PUBLIC_USER },
  sessionType: { include: { schedule: true } },
  sessionTag: true,
  users: { include: { user: { select: PUBLIC_USER } } },
} as const;

export async function findSession(workspaceId: number, sessionId: string) {
  const session = await prisma.session.findFirst({
    where: { id: sessionId, sessionType: { workspaceGroupId: workspaceId } },
    include: { sessionType: true, sessionTag: true, users: true },
  });
  if (!session) fail(404, "Session not found");
  return session!;
}

export async function findSessionType(workspaceId: number, sessionTypeId: string) {
  const type = await prisma.sessionType.findFirst({
    where: { id: sessionTypeId, workspaceGroupId: workspaceId },
    include: { schedule: true, hostingRoles: true },
  });
  if (!type) fail(404, "Session type not found");
  return type!;
}

/** Make sure a user is part of this workspace before giving them a session or role. */
export async function requireMember(workspaceId: number, userId: bigint) {
  const member = await prisma.user.findFirst({
    where: {
      userid: userId,
      OR: [
        { workspaceMemberships: { some: { workspaceGroupId: workspaceId } } },
        { roles: { some: { workspaceGroupId: workspaceId } } },
      ],
    },
    select: PUBLIC_USER,
  });
  if (!member) fail(404, "That person isn't a member of this workspace");
  return member!;
}

/** The display name to use in messages. */
export function nameOf(u: { username?: string | null; displayName?: string | null; userid?: bigint } | null | undefined) {
  return u?.username || u?.displayName || (u?.userid ? `User ${u.userid}` : "Someone");
}

/** Session slots are stored as JSON; read them safely. */
export type SlotDef = { id: string; name?: string; slots?: number; hostRole?: string; groupRoles?: number[]; roleIds?: string[] };
export function slotsOf(sessionType: { slots?: unknown } | null | undefined): SlotDef[] {
  const raw = (sessionType as any)?.slots;
  return Array.isArray(raw) ? (raw.filter((s: any) => s && typeof s.id === "string") as SlotDef[]) : [];
}

/** Serialise for JSON (BigInt → string). */
export function toJson<T>(value: T): any {
  return JSON.parse(JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
}
