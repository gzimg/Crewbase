import type { NextApiRequest, NextApiResponse } from "next";
import { waitUntil } from "@vercel/functions";
import { workspaceForKey, validUserId, startSession, endSession } from "@/lib/activity/tracker";

/**
 * Called by the in-game tracker when a player joins or leaves.
 * POST ?type=create { userid, placeid }   or   POST ?type=end { userid, idleTime (minutes), messages }
 * Header: authorization: <workspace activity key>
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed" });
  const ws = await workspaceForKey(req.headers.authorization);
  if (!ws) return res.status(401).json({ success: false, error: "Unauthorized" });

  const userId = validUserId(req.body?.userid);
  if (!userId) return res.status(400).json({ success: false, error: "Invalid or missing userid" });

  try {
    if (req.query.type === "create") {
      const result = await startSession(ws, userId, req.body?.placeid);
      if (result === "below_rank") return res.status(200).json({ success: true, tracked: false, error: "User is not the right rank" });
      if (result === "already_active") return res.status(200).json({ success: true, tracked: true, note: "Session already running" });
      // Bring their roles up to date in the background (slow Roblox lookups)
      waitUntil(import("@/utils/permissionsManager").then(({ checkSpecificUser }) => checkSpecificUser(Number(userId))).catch(() => {}));
      return res.status(200).json({ success: true, tracked: true });
    }
    if (req.query.type === "end") {
      const result = await endSession(ws, userId, req.body?.idleTime, req.body?.messages);
      if (result === "not_found") return res.status(404).json({ success: false, error: "Session not found" });
      return res.status(200).json({ success: true });
    }
    return res.status(400).json({ success: false, error: "Missing query type (create or end)" });
  } catch (e) {
    console.error("[activity] session error", e);
    return res.status(500).json({ success: false, error: "Something went wrong" });
  }
}
