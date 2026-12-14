import type { NextApiRequest, NextApiResponse } from "next";
import { withSessionRoute } from "@/lib/withSession";
import prisma from "@/utils/database";
import { getLinkedUser, setLink } from "@/utils/discordSync";

/** Finishes "Continue with Discord": logs in, or links Discord to the current account. */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  const session = req.session as any;
  const mode = session.discordMode === "link" ? "link" : "login";
  const back = mode === "link" ? "/account" : "/login";
  const { code, state, error } = req.query;

  if (error) return res.redirect(`${back}?error=discord_cancelled`);
  if (!code || !state || state !== session.discordState) return res.redirect(`${back}?error=discord_failed`);
  delete session.discordState;
  delete session.discordMode;

  const site = (process.env.NEXTAUTH_URL || "https://crewbase.dev").replace(/\/+$/, "");
  let discordId: string | null = null;
  try {
    const tokenRes = await fetch("https://discord.com/api/v10/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.DISCORD_BOT_APPLICATION_ID || "",
        client_secret: process.env.DISCORD_CLIENT_SECRET || "",
        grant_type: "authorization_code",
        code: String(code),
        redirect_uri: `${site}/api/auth/discord/callback`,
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!tokenRes.ok) throw new Error("token");
    const token = await tokenRes.json();
    const me = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(6000) });
    if (!me.ok) throw new Error("me");
    discordId = String((await me.json()).id);
  } catch {
    await req.session.save();
    return res.redirect(`${back}?error=discord_failed`);
  }

  // Linking Discord to the account you’re logged in to
  if (mode === "link") {
    if (!req.session.userid) return res.redirect("/login");
    await setLink(discordId, String(req.session.userid));
    await req.session.save();
    return res.redirect("/account?discord=linked");
  }

  // Logging in: only works once Discord is linked to a Crewbase (Roblox) account
  const userId = await getLinkedUser(discordId);
  if (!userId) {
    await req.session.save();
    return res.redirect("/login?error=discord_not_linked");
  }
  const user = await prisma.user.findUnique({ where: { userid: BigInt(userId) }, select: { registered: true, banned: true } });
  if (!user?.registered) return res.redirect("/login?error=discord_not_linked");
  if (user.banned) return res.redirect("/login?error=account_suspended");

  {
    const { getSiteSettings } = await import("@/utils/siteSettings");
    const { getSiteRole } = await import("@/utils/siteRoles");
    const site = await getSiteSettings();
    if (site.maintenance.enabled && !(await getSiteRole(userId))) return res.redirect("/maintenance");
  }

  req.session.userid = Number(userId);
  await req.session.save();
  return res.redirect("/workspaces");
}

export default withSessionRoute(handler);
