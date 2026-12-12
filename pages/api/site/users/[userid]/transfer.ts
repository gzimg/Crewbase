import type { NextApiRequest, NextApiResponse } from "next";
import { withSessionRoute } from "@/lib/withSession";
import { requireSiteRole, logSiteAction } from "@/utils/siteRoles";
import { robloxUser, previewTransfer, performTransfer, historyFor } from "@/utils/accountTransfer";

/**
 * Site admins: move someone’s account to another Roblox account, for people who lost
 * access to their old one. GET ?to=username previews it; POST { toUsername, reason } does it.
 */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  const caller = await requireSiteRole(req, res, "admin");
  if (!caller) return;
  const fromId = String(req.query.userid);
  if (!/^\d{1,15}$/.test(fromId)) return res.status(400).json({ success: false, error: "Invalid user" });

  if (req.method === "GET") {
    const history = await historyFor(fromId);
    if (!req.query.to) return res.status(200).json({ success: true, history });
    const target = await robloxUser({ username: String(req.query.to) });
    if (!target) return res.status(404).json({ success: false, error: "No Roblox account with that username" });
    return res.status(200).json({ success: true, history, target: { id: target.id, name: target.name, avatar: target.avatar }, preview: await previewTransfer(fromId, target.id) });
  }
  if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed" });

  const reason = String(req.body?.reason || "").trim();
  if (reason.length < 10) return res.status(400).json({ success: false, error: "Write down why (at least 10 characters), for the record" });
  const target = await robloxUser({ username: String(req.body?.toUsername || "") });
  if (!target) return res.status(404).json({ success: false, error: "No Roblox account with that username" });
  try {
    const record = await performTransfer({ fromId, to: target, byId: String(caller.userId), byName: null, viaStaff: true, reason });
    await logSiteAction({ actorId: caller.userId, action: "transfer_account", targetId: target.id, detail: `${record.fromName} → ${record.toName}: ${reason}` });
    return res.status(200).json({ success: true, record });
  } catch (error: any) {
    return res.status(400).json({ success: false, error: error?.message || "The move didn’t go through, and nothing was changed." });
  }
}

export default withSessionRoute(handler);
