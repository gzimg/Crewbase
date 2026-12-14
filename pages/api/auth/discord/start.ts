import type { NextApiRequest, NextApiResponse } from "next";
import crypto from "crypto";
import { withSessionRoute } from "@/lib/withSession";

/**
 * Starts "Continue with Discord".
 * ?mode=login logs in with a Discord account that’s already linked to a Crewbase account.
 * ?mode=link links Discord to the account you’re logged in to.
 */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  const clientId = process.env.DISCORD_BOT_APPLICATION_ID;
  if (!clientId || !process.env.DISCORD_CLIENT_SECRET) return res.redirect("/login?error=discord_unavailable");
  const mode = req.query.mode === "link" ? "link" : "login";
  if (mode === "link" && !req.session.userid) return res.redirect("/login");
  if (mode === "login" && req.session.userid) return res.redirect("/workspaces");

  const state = crypto.randomBytes(16).toString("hex");
  (req.session as any).discordState = state;
  (req.session as any).discordMode = mode;
  await req.session.save();

  const site = (process.env.NEXTAUTH_URL || "https://crewbase.dev").replace(/\/+$/, "");
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: `${site}/api/auth/discord/callback`,
    scope: "identify",
    state,
    prompt: "none",
  });
  return res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
}

export default withSessionRoute(handler);
