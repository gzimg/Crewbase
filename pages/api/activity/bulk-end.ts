import type { NextApiRequest, NextApiResponse } from "next";
import { workspaceForKey, validUserId, endSession } from "@/lib/activity/tracker";

/**
 * Called by the in-game tracker when a server shuts down: ends everyone's session at once.
 * POST { sessions: [{ userid, idleTime (minutes), messages }] }  → { success, processed, failed }
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed" });
  const ws = await workspaceForKey(req.headers.authorization);
  if (!ws) return res.status(401).json({ success: false, error: "Unauthorized" });

  const list = req.body?.sessions;
  if (!Array.isArray(list)) return res.status(400).json({ success: false, error: "Sessions array is required" });
  if (list.length > 200) return res.status(400).json({ success: false, error: "Too many sessions in one request" });

  let processed = 0;
  let failed = 0;
  await Promise.all(
    list.map(async (s: any) => {
      const userId = validUserId(s?.userid);
      if (!userId) return failed++;
      try {
        const r = await endSession(ws, userId, s.idleTime, s.messages);
        r === "not_found" ? failed++ : processed++;
      } catch {
        failed++;
      }
    })
  );
  return res.status(200).json({ success: true, processed, failed });
}
