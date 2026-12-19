import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "@/utils/database";
import { checkCalendarToken, buildCalendar } from "@/lib/sessions/calendar";
import { getWorkspaceAccess } from "@/lib/sessions/access";

/**
 * The .ics feed behind a calendar link: sessions you host or have a role in,
 * from 30 days ago to 6 months ahead. Calendar apps fetch this without logging
 * in, so the signed token in the file name is what proves it's yours.
 */
const hits = new Map<string, { n: number; reset: number }>();

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).end();
  const workspaceId = Number.parseInt(String(req.query.id), 10);
  const m = /^(\d{1,20})-([0-9a-f]{40})\.ics$/.exec(String(req.query.file || ""));
  if (!Number.isFinite(workspaceId) || !m) return res.status(404).end("Not found");
  const [, userId, token] = m;

  const now = Date.now();
  const h = hits.get(userId);
  if (!h || now > h.reset) hits.set(userId, { n: 1, reset: now + 60_000 });
  else if (++h.n > 30) return res.status(429).end("Too many requests");

  if (!(await checkCalendarToken(workspaceId, userId, token))) return res.status(404).end("Not found");
  const access = await getWorkspaceAccess(userId, workspaceId);
  if (!access.isMember) return res.status(404).end("Not found");

  const uid = BigInt(userId);
  const [workspace, sessions] = await Promise.all([
    prisma.workspace.findUnique({ where: { groupId: workspaceId }, select: { groupName: true } }),
    prisma.session.findMany({
      where: {
        sessionType: { workspaceGroupId: workspaceId },
        date: { gte: new Date(now - 30 * 24 * 3600_000), lte: new Date(now + 183 * 24 * 3600_000) },
        OR: [{ ownerId: uid }, { users: { some: { userid: uid } } }],
      },
      include: { sessionType: { select: { name: true, slots: true } }, users: { where: { userid: uid } } },
      orderBy: { date: "asc" },
      take: 1000,
    }),
  ]);

  const site = (process.env.NEXTAUTH_URL || "https://crewbase.dev").replace(/\/$/, "");
  const events = sessions.map((s) => {
    const slots: any[] = Array.isArray(s.sessionType?.slots) ? (s.sessionType!.slots as any[]) : [];
    const myRoles = s.users.map((u) => slots.find((x) => x?.id === u.roleID)?.name).filter(Boolean);
    const parts = [s.ownerId === uid ? "Hosting" : null, ...myRoles].filter(Boolean);
    return {
      id: s.id,
      title: `${s.name || s.sessionType?.name || "Session"}${parts.length ? ` (${parts.join(", ")})` : ""}`,
      start: s.date,
      minutes: s.duration || 30,
      description: `${workspace?.groupName || "Crewbase"} session${s.sessionType?.name ? `: ${s.sessionType.name}` : ""}`,
      url: `${site}/workspace/${workspaceId}/sessions`,
    };
  });

  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", `inline; filename="crewbase-sessions.ics"`);
  res.setHeader("Cache-Control", "private, max-age=900");
  return res.status(200).send(buildCalendar(`${workspace?.groupName || "Crewbase"} sessions`, events));
}
