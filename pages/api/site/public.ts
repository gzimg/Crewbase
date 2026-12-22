import type { NextApiRequest, NextApiResponse } from "next";
import { getSiteSettings } from "@/utils/siteSettings";
import { getMode, getState, usingBackup } from "@/lib/db/failover";

/** Public site status: the announcement banner and maintenance message. No login needed. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ success: false, error: "Method not allowed" });
  try {
    const site = await getSiteSettings();
    // Crewbase: tell everyone when the site is running on the backup database
    await getState().catch(() => null);
    const onBackup = usingBackup();
    const database = onBackup ? { backup: true, readOnly: (await getMode()) !== "full" } : null;
    res.setHeader("Cache-Control", "public, max-age=30");
    return res.status(200).json({
      success: true,
      announcement: site.announcement.enabled && site.announcement.text ? site.announcement : null,
      maintenance: { enabled: site.maintenance.enabled, message: site.maintenance.message },
      registrationsOpen: site.registrations.open,
      database,
    });
  } catch {
    return res.status(200).json({ success: true, announcement: null, maintenance: { enabled: false, message: "" }, registrationsOpen: true });
  }
}
