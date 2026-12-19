import type { NextApiRequest, NextApiResponse } from "next";
import { workspaceForKey } from "@/lib/activity/tracker";

/**
 * New: the Crewbase tracker asks for its settings when a server starts, so
 * changes made on the website (like the minimum rank) apply without editing the game.
 * GET (header authorization: key) → { success, groupId, minRank, idleEnabled }
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ success: false, error: "Method not allowed" });
  const ws = await workspaceForKey(req.headers.authorization);
  if (!ws) return res.status(401).json({ success: false, error: "Unauthorized" });
  return res.status(200).json({ success: true, groupId: Number(ws.groupId), minRank: ws.minRank, idleEnabled: ws.idleEnabled });
}
