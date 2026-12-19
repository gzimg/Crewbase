import crypto from "crypto";
import { getConfig, setConfig } from "@/utils/configEngine";

/**
 * New in Crewbase: calendar subscriptions.
 *
 * Each person gets a private link to an .ics feed of the sessions they host or
 * work in, which Google Calendar, Apple Calendar and Outlook can subscribe to.
 * The link holds a signed token, so it works without logging in. Resetting it
 * bumps a version number, which makes every older link stop working.
 */
const KEY = "sessions_calendar_versions";

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set");
  return s;
}

async function versions(workspaceId: number): Promise<Record<string, number>> {
  const v = await getConfig(KEY, workspaceId).catch(() => null);
  return v && typeof v === "object" ? (v as Record<string, number>) : {};
}

function sign(workspaceId: number, userId: string, version: number) {
  return crypto.createHmac("sha256", secret()).update(`calendar:${workspaceId}:${userId}:${version}`).digest("hex").slice(0, 40);
}

export async function calendarToken(workspaceId: number, userId: bigint) {
  const v = (await versions(workspaceId))[String(userId)] || 0;
  return sign(workspaceId, String(userId), v);
}

export async function resetCalendarToken(workspaceId: number, userId: bigint) {
  const all = await versions(workspaceId);
  all[String(userId)] = (all[String(userId)] || 0) + 1;
  await setConfig(KEY, all, workspaceId);
  return sign(workspaceId, String(userId), all[String(userId)]);
}

export async function checkCalendarToken(workspaceId: number, userId: string, token: string) {
  if (!/^\d{1,20}$/.test(userId) || !/^[0-9a-f]{40}$/.test(token)) return false;
  const v = (await versions(workspaceId))[userId] || 0;
  const expected = sign(workspaceId, userId, v);
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
}

/* ---------- iCalendar (RFC 5545) output ---------- */

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Lines longer than 75 bytes must be folded. */
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 75) {
    let cut = 75;
    while (Buffer.byteLength(rest.slice(0, cut)) > 75) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
  }
  out.push(rest);
  return out.join("\r\n");
}

export type CalendarEvent = {
  id: string;
  title: string;
  start: Date;
  minutes: number;
  description?: string;
  url?: string;
  cancelled?: boolean;
};

export function buildCalendar(name: string, events: CalendarEvent[]) {
  const now = stamp(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Crewbase//Sessions//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`,
    "X-PUBLISHED-TTL:PT1H",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
  ];
  for (const e of events) {
    const end = new Date(e.start.getTime() + e.minutes * 60_000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id}@crewbase.dev`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(e.start)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${esc(e.title)}`,
      ...(e.description ? [`DESCRIPTION:${esc(e.description)}`] : []),
      ...(e.url ? [`URL:${e.url}`] : []),
      `STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(e.title)}`,
      "TRIGGER:-PT15M",
      "END:VALARM",
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
