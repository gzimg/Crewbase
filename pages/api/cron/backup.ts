import type { NextApiRequest, NextApiResponse } from "next";
import { checkCronRequest } from "@/utils/cronAuth";
import { backupNow } from "@/lib/db/backup";
import { backupConfigured } from "@/lib/db/failover";

/**
 * Nightly: copy the main database to the backup database (BACKUP_DATABASE_URL).
 * Does nothing if no backup is set up, or while the site is running on the backup.
 * Written for Crewbase.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!checkCronRequest(req, res)) return;
  if (!backupConfigured) return res.status(200).json({ success: true, skipped: "No backup database set up" });
  try {
    const r = await backupNow();
    return res.status(200).json({ success: true, ...r });
  } catch (e: any) {
    console.error("[CRON] Backup failed:", e?.message);
    return res.status(500).json({ success: false, error: e?.message || "Backup failed" });
  }
}
