import type { NextApiRequest, NextApiResponse } from "next";
import { withPermissionCheck } from "@/utils/permissionsManager";
import prisma from "@/utils/database";
import { getGroupInfo } from "@/utils/roblox";
import { listItems } from "@/utils/teamStore";

/**
 * The workspace overview: community numbers for everyone (cached briefly),
 * plus “your week” for the person looking.
 */
const shared = new Map<string, { at: number; data: any }>();

async function communityStats(groupId: number) {
  const key = String(groupId);
  const hit = shared.get(key);
  if (hit && Date.now() - hit.at < 120_000) return hit.data;
  const gid = BigInt(groupId);
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [group, staff, sessions, live, joined] = await Promise.all([
    getGroupInfo(groupId).catch(() => null) as Promise<any>,
    prisma.workspaceMember.count({ where: { workspaceGroupId: gid } }),
    prisma.activitySession.findMany({ where: { workspaceGroupId: gid, startTime: { gte: weekAgo }, archived: { not: true } }, select: { userId: true, startTime: true, endTime: true, idleTime: true, active: true }, take: 100_000 }),
    prisma.activitySession.count({ where: { workspaceGroupId: gid, active: true, archived: { not: true } } }),
    prisma.workspaceMember.count({ where: { workspaceGroupId: gid, joinDate: { gte: weekAgo } } }),
  ]);
  const now = Date.now();
  const minutes = sessions.reduce((s, x) => s + Math.max(0, ((x.endTime ? x.endTime.getTime() : x.active ? now : x.startTime.getTime()) - x.startTime.getTime()) / 60000 - Number(x.idleTime || 0) / 60), 0);
  const data = {
    groupMembers: typeof group?.memberCount === "number" ? group.memberCount : null,
    staff,
    activeThisWeek: new Set(sessions.map((s) => s.userId.toString())).size,
    hoursThisWeek: Math.round(minutes / 60),
    inGameNow: live,
    joinedThisWeek: joined,
  };
  shared.set(key, { at: Date.now(), data });
  return data;
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  const groupId = parseInt(String(req.query.id));
  const me = BigInt(req.session.userid!);
  const meId = String(req.session.userid);
  const now = new Date();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);

  const [community, mySessions, myShifts, tasks] = await Promise.all([
    communityStats(groupId),
    prisma.activitySession.findMany({ where: { workspaceGroupId: BigInt(groupId), userId: me, startTime: { gte: weekAgo }, archived: { not: true } }, select: { startTime: true, endTime: true, idleTime: true, active: true } }),
    prisma.sessionUser.findMany({
      where: { userid: me, session: { date: { gte: now }, ended: null, sessionType: { workspaceGroupId: BigInt(groupId) } } },
      select: { session: { select: { name: true, date: true, sessionType: { select: { name: true } } } } },
      take: 20,
    }),
    listItems(groupId, "tasks", { take: 300 }).catch(() => []),
  ]);
  const minutes = mySessions.reduce((s, x) => s + Math.max(0, ((x.endTime ? x.endTime.getTime() : x.active ? Date.now() : x.startTime.getTime()) - x.startTime.getTime()) / 60000 - Number(x.idleTime || 0) / 60), 0);
  const next = myShifts.map((s) => s.session).sort((a, b) => a.date.getTime() - b.date.getTime())[0];

  return res.status(200).json({
    success: true,
    community,
    me: {
      minutesThisWeek: Math.round(minutes),
      nextShift: next ? { name: next.name || next.sessionType?.name || "Session", date: next.date } : null,
      upcomingShifts: myShifts.length,
      openTasks: tasks.filter((t: any) => t.assigneeId === meId && t.status !== "done").length,
    },
  });
}

export default withPermissionCheck(handler);
