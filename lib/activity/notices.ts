import { fail, textParam } from "@/lib/sessions/route";

/** Shared checks for inactivity notices. */
const DAY = 24 * 3600_000;

export function noticeDates(startRaw: unknown, endRaw: unknown, opts: { allowPast?: boolean } = {}) {
  const start = new Date(typeof startRaw === "number" || typeof startRaw === "string" ? startRaw : NaN);
  const end = new Date(typeof endRaw === "number" || typeof endRaw === "string" ? endRaw : NaN);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) fail(400, "Pick a start and end date");
  if (end <= start) fail(400, "The end date must be after the start date");
  if (end.getTime() - start.getTime() > 366 * DAY) fail(400, "A notice can last up to a year");
  if (!opts.allowPast && end.getTime() < Date.now() - DAY) fail(400, "That notice would already be over");
  if (start.getTime() > Date.now() + 366 * DAY) fail(400, "A notice can start up to a year from now");
  return { start, end };
}

export const noticeReason = (v: unknown) => textParam(v, "Reason", 1000);
