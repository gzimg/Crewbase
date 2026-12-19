import type { NextApiRequest } from "next";
import prisma from "@/utils/database";
import { visibleKinds, type WorkspaceAccess } from "./access";
import { SESSION_INCLUDE, toJson } from "./queries";
import { fail } from "./route";

/**
 * Sessions in a date range, filtered to the kinds this person may see.
 * Range: ?startDate&endDate (ISO), or ?date=YYYY-MM-DD with ?timezoneOffset (minutes, like JS getTimezoneOffset()).
 * `upcomingOnly` hides sessions that started more than an hour ago.
 */
export async function listSessions(req: NextApiRequest, workspaceId: number, access: WorkspaceAccess, upcomingOnly: boolean) {
  const { startDate, endDate, date, timezoneOffset } = req.query;
  let gte: Date | undefined;
  let lte: Date | undefined;

  if (startDate && endDate) {
    gte = new Date(String(startDate));
    lte = new Date(String(endDate));
  } else if (date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date));
    if (!m) fail(400, "Invalid date");
    const offset = Number(timezoneOffset || 0);
    if (!Number.isFinite(offset) || Math.abs(offset) > 14 * 60) fail(400, "Invalid timezone");
    // Midnight to midnight in the viewer's own timezone
    const startUtc = Date.UTC(Number(m![1]), Number(m![2]) - 1, Number(m![3])) + offset * 60_000;
    gte = new Date(startUtc);
    lte = new Date(startUtc + 24 * 3600_000 - 1);
  }
  if ((gte && isNaN(gte.getTime())) || (lte && isNaN(lte.getTime()))) fail(400, "Invalid date range");
  if (gte && lte && lte.getTime() - gte.getTime() > 400 * 24 * 3600_000) fail(400, "Date range is too long");

  if (upcomingOnly) {
    const hourAgo = new Date(Date.now() - 3600_000);
    if (!gte || gte < hourAgo) gte = hourAgo;
  }

  const kinds = visibleKinds(access);
  if (!kinds.length) return [];
  const allKinds = kinds.length === 4;

  const sessions = await prisma.session.findMany({
    where: {
      sessionType: { workspaceGroupId: workspaceId },
      ...(gte || lte ? { date: { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) } } : {}),
      // "other" also covers sessions with no type stored
      ...(allKinds
        ? {}
        : { OR: [{ type: { in: kinds } }, ...(kinds.includes("other") ? [{ type: null }] : [])] }),
    },
    include: SESSION_INCLUDE,
    orderBy: { date: "asc" },
    take: 2000,
  });
  return toJson(sessions);
}
