import type { NextApiRequest, NextApiResponse } from "next";
import { withSessionRoute } from "@/lib/withSession";
import prisma from "@/utils/database";

const tries = new Map<string, { count: number; reset: number }>();
import { fetchOpenCloudGroupMembers } from "@/utils/openCloud";

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ valid: false, message: "Method not allowed" });
  }

  // Crewbase: only for signed-in users, or during first-time setup before anyone can
  // sign in. Firefli let anyone on the internet test any key through this server.
  if (req.method !== "POST") return res.status(405).json({ valid: false, message: "Method not allowed" });
  if (!req.session?.userid) {
    const setUp = await prisma.workspace.findFirst({ select: { groupId: true } }).catch(() => null);
    if (setUp) return res.status(401).json({ valid: false, message: "Sign in first" });
  }
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
  const now = Date.now();
  const hit = tries.get(ip);
  if (hit && hit.reset > now) {
    if (++hit.count > 10) return res.status(429).json({ valid: false, message: "Too many tries. Wait a minute and try again." });
  } else tries.set(ip, { count: 1, reset: now + 60_000 });

  const { apiKey, groupId } = req.body || {};
  if (typeof apiKey === "string" && apiKey.length > 2000) return res.status(400).json({ valid: false, message: "That key is too long" });

  if (!apiKey || typeof apiKey !== "string") {
    return res.status(400).json({ valid: false, message: "API key is required" });
  }

  if (!groupId || isNaN(Number(groupId))) {
    return res.status(400).json({ valid: false, message: "Valid group ID is required" });
  }

  const parsedGroupId = Number(groupId);

  try {
    const result = await fetchOpenCloudGroupMembers(parsedGroupId, apiKey, 1);
    return res.status(200).json({
      valid: true,
      memberCount: result.members.length,
      message: "Successfully connected! API key is valid for this group.",
    });
  } catch (error: any) {
    console.error("[test-roblox-key] Validation failed:", error.message);

    let message = "API key is invalid or lacks the required permissions.";
    if (error.message?.includes("403")) {
      message =
        "API key lacks permission to read this group's members. Make sure the Group API system is added with Read access for your group.";
    } else if (
      error.message?.includes("401") ||
      error.message?.includes("Invalid API Key")
    ) {
      message = "Invalid API key. Please check the key and try again.";
    } else if (error.message?.includes("IP")) {
      message = "Your server's IP is not in the API key's allowed IPs.";
    }

    return res.status(200).json({ valid: false, message });
  }
}

export default withSessionRoute(handler);
