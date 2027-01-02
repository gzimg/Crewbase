import type { NextApiRequest, NextApiResponse } from "next";
import { withSessionRoute } from "@/lib/withSession";
import { requireSiteRole, logSiteAction } from "@/utils/siteRoles";
import { backupBase, backupConfigured, getMode, getState, setMode, usingBackup, mainBase, type FailoverMode } from "@/lib/db/failover";
import { backupNow, getLastCopy, switchBackToMain } from "@/lib/db/backup";

/**
 * Site admin → Backup. Written for Crewbase.
 * GET  → { configured, mode, state, lastCopy, mainReachable, usingBackup }
 * POST { action: "mode", mode } | { action: "backup" } | { action: "switch-back" }
 */
export const config = { maxDuration: 300 };

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const caller = await requireSiteRole(req, res, "admin");
  if (!caller) return;

  if (req.method === "GET") {
    if (!backupConfigured) return res.status(200).json({ success: true, configured: false });
    let mainReachable = true;
    try {
      await mainBase.$queryRawUnsafe("SELECT 1");
    } catch {
      mainReachable = false;
    }
    try {
      await backupBase!.$queryRawUnsafe("SELECT 1");
      const [mode, state, lastCopy] = await Promise.all([getMode(true), getState(true), getLastCopy()]);
      return res.status(200).json({ success: true, configured: true, mode, state, lastCopy, mainReachable, usingBackup: usingBackup() });
    } catch (e: any) {
      const m = String(e?.message || e);
      const backupError = /EMAXCONNSESSION|max clients reached/i.test(m)
        ? "Supabase's session pooler is full: it allows only 15 connections, shared by every running copy of the site. In Vercel, change BACKUP_DATABASE_URL to Supabase's transaction pooler link (the same link with port 6543 instead of 5432), then redeploy."
        : `Couldn't reach the backup database: ${m}`;
      return res.status(200).json({ success: true, configured: true, backupError, mainReachable });
    }
  }

  if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed" });
  if (!backupConfigured) return res.status(400).json({ success: false, error: "Add BACKUP_DATABASE_URL in Vercel and redeploy first." });
  const action = req.body?.action;

  try {
    if (action === "mode") {
      const mode = req.body?.mode as FailoverMode;
      if (!["off", "read-only", "full"].includes(mode)) return res.status(400).json({ success: false, error: "Pick off, read-only or full" });
      await setMode(mode);
      await logSiteAction({ actorId: caller.userId, action: "set_backup_mode", detail: mode }).catch(() => {});
      return res.status(200).json({ success: true });
    }
    if (action === "backup") {
      const r = await backupNow();
      await logSiteAction({ actorId: caller.userId, action: "backup_now", detail: `${r.rows} rows` }).catch(() => {});
      return res.status(200).json({ success: true, ...r });
    }
    if (action === "switch-back") {
      let reachable = true;
      try {
        await mainBase.$queryRawUnsafe("SELECT 1");
      } catch {
        reachable = false;
      }
      if (!reachable) return res.status(400).json({ success: false, error: "The main database still isn't answering. Try again once it's back." });
      const r = await switchBackToMain();
      await logSiteAction({ actorId: caller.userId, action: "backup_switch_back", detail: r.copied ? `copied ${r.result?.rows} rows back` : "no changes to copy" }).catch(() => {});
      return res.status(200).json({ success: true, ...r });
    }
    return res.status(400).json({ success: false, error: "Unknown action" });
  } catch (e: any) {
    return res.status(400).json({ success: false, error: e?.message || "That didn't work" });
  }
}

export default withSessionRoute(handler);
