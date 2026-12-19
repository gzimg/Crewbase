import type { NextApiRequest, NextApiResponse } from "next";
import { workspaceForKey, validUserId, startSession, endSession } from "@/lib/activity/tracker";

/**
 * Several joins and leaves in one request, in order.
 * POST { events: [{ type: "create" | "end", userid, placeid?, idleTime?, messages? }] }
 * → { success, results: { created, ended, failed, errors } }
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed" });
  const ws = await workspaceForKey(req.headers.authorization);
  if (!ws) return res.status(401).json({ success: false, error: "Unauthorized" });

  const events = req.body?.events;
  if (!Array.isArray(events) || !events.length) return res.status(400).json({ success: false, error: "Events array is required and must not be empty" });
  if (events.length > 200) return res.status(400).json({ success: false, error: "Too many events in one request" });

  const results = { created: 0, ended: 0, failed: 0, errors: [] as string[] };
  for (const e of events) {
    const userId = validUserId(e?.userid);
    if (!userId) {
      results.failed++;
      results.errors.push(`Invalid userid: ${String(e?.userid).slice(0, 30)}`);
      continue;
    }
    try {
      if (e.type === "create") {
        if ((await startSession(ws, userId, e.placeid)) === "started") results.created++;
      } else if (e.type === "end") {
        if ((await endSession(ws, userId, e.idleTime, e.messages)) !== "not_found") results.ended++;
        else results.failed++;
      } else {
        results.failed++;
        results.errors.push(`Unknown event type for ${userId}`);
      }
    } catch {
      results.failed++;
      results.errors.push(`Failed for ${userId}`);
    }
  }
  return res.status(200).json({ success: true, results });
}
