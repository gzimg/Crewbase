import type { NextApiRequest, NextApiResponse } from "next";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import { getConfig, setConfig } from "@/utils/configEngine";
import { withPermissionCheck } from "@/utils/permissionsManager";

/**
 * Download the Crewbase activity tracker for this workspace, with its address
 * and activity key filled in. Makes a key first if the workspace doesn't have one.
 */
export default withPermissionCheck(handler, "admin");

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ success: false, error: "Method not allowed" });
  const workspaceId = parseInt(req.query.id as string, 10);

  let config: any = await getConfig("activity", workspaceId);
  if (!config?.key) {
    config = { ...(config || {}), key: crypto.randomBytes(24).toString("hex") };
    // Must finish saving before the file goes out, or the game would get a key Crewbase doesn't know
    await setConfig("activity", config, workspaceId);
  }

  const forwardedProto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0];
  const site = new URL(process.env.NEXTAUTH_URL || `${forwardedProto}://${req.headers.host}`).origin;
  const template = fs.readFileSync(path.join(process.cwd(), "Crewbase-activity.rbxmx"), "utf8");
  const file = template.split("<apikey>").join(config.key).split("<url>").join(site);

  res.setHeader("Content-Type", "application/rbxmx");
  res.setHeader("Content-Disposition", "attachment; filename=Crewbase-activity.rbxmx");
  res.setHeader("Cache-Control", "private, no-store");
  return res.status(200).send(file);
}
