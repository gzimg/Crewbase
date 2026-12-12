import type { NextApiRequest, NextApiResponse } from "next";
import { withSessionRoute } from "@/lib/withSession";
import { validateOrigin } from "@/utils/csrf";
import prisma from "@/utils/database";
import {
  robloxUser, previewTransfer, startChallenge, getChallenge, markVerified, cancelChallenge, performTransfer, historyFor, lastTransferAt, COOLDOWN_DAYS,
} from "@/utils/accountTransfer";

/**
 * Moving your Crewbase account to a different Roblox account, step by step.
 * GET: where you are (current request, history, cooldown).
 * POST { step: "start", username } → checks the new account and gives you a phrase
 * POST { step: "verify" } → checks the phrase is in the new account’s About section
 * POST { step: "confirm", confirmUsername } → moves everything
 * DELETE → cancels
 */
const attempts = new Map<string, number[]>();

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const me = req.session.userid ? String(req.session.userid) : null;
  if (!me) return res.status(401).json({ success: false, error: "Log in first" });

  const user = await prisma.user.findUnique({ where: { userid: BigInt(me) }, select: { username: true, banned: true } });
  if (!user || user.banned) return res.status(403).json({ success: false, error: "This account can’t be moved" });

  const last = await lastTransferAt(me);
  const nextAllowed = last ? last + COOLDOWN_DAYS * 86_400_000 : null;

  if (req.method === "GET") {
    const challenge = await getChallenge(me);
    return res.status(200).json({
      success: true,
      username: user.username,
      challenge: challenge ? { ...challenge, preview: await previewTransfer(me, challenge.toId) } : null,
      history: await historyFor(me),
      nextAllowed: nextAllowed && nextAllowed > Date.now() ? new Date(nextAllowed).toISOString() : null,
    });
  }
  if (!validateOrigin(req)) return res.status(403).json({ success: false, error: "Invalid request origin" });

  if (req.method === "DELETE") {
    await cancelChallenge(me);
    return res.status(200).json({ success: true });
  }
  if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed" });

  // Light rate limit: 20 steps an hour
  const now = Date.now();
  const recent = (attempts.get(me) || []).filter((t) => now - t < 3_600_000);
  if (recent.length >= 20) return res.status(429).json({ success: false, error: "Too many tries. Please wait a little and try again." });
  attempts.set(me, [...recent, now]);

  if (nextAllowed && nextAllowed > now) {
    return res.status(400).json({ success: false, error: `You moved accounts recently. You can move again on ${new Date(nextAllowed).toDateString()}.` });
  }

  const step = req.body?.step;
  if (step === "start") {
    const username = String(req.body?.username || "").trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return res.status(400).json({ success: false, error: "Enter a valid Roblox username" });
    const target = await robloxUser({ username });
    if (!target) return res.status(400).json({ success: false, error: "We couldn’t find that Roblox account" });
    if (target.id === me) return res.status(400).json({ success: false, error: "That’s the account you’re already using" });
    if (target.isBanned) return res.status(400).json({ success: false, error: "That Roblox account is banned on Roblox" });
    const preview = await previewTransfer(me, target.id);
    if (preview.conflicts.length) {
      return res.status(400).json({ success: false, error: "That Roblox account is already being used on Crewbase, with its own records. Use a different account, or ask Crewbase staff to help merge them." });
    }
    const challenge = await startChallenge(me, target);
    return res.status(200).json({ success: true, challenge: { ...challenge, preview } });
  }

  const challenge = await getChallenge(me);
  if (!challenge) return res.status(400).json({ success: false, error: "Your request expired. Start again." });

  if (step === "verify") {
    const target = await robloxUser({ id: challenge.toId });
    if (!target) return res.status(502).json({ success: false, error: "Roblox didn’t answer. Try again in a moment." });
    if (!target.description.toLowerCase().includes(challenge.phrase.toLowerCase())) {
      return res.status(400).json({ success: false, error: "We couldn’t find the phrase in that account’s About section yet. Save it on Roblox, wait a few seconds, and try again." });
    }
    await markVerified(me);
    return res.status(200).json({ success: true, verified: true });
  }

  if (step === "confirm") {
    if (!challenge.verifiedAt || now - challenge.verifiedAt > 30 * 60_000) return res.status(400).json({ success: false, error: "Verify the new account first (it stays verified for 30 minutes)." });
    if (String(req.body?.confirmUsername || "").trim().toLowerCase() !== String(user.username || "").toLowerCase()) {
      return res.status(400).json({ success: false, error: "Type your current username exactly to confirm" });
    }
    const target = await robloxUser({ id: challenge.toId });
    if (!target) return res.status(502).json({ success: false, error: "Roblox didn’t answer. Try again in a moment." });
    try {
      await performTransfer({ fromId: me, to: target, byId: me, byName: user.username, viaStaff: false });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error?.message || "The move didn’t go through, and nothing was changed." });
    }
    // You’re now signed in as the new account
    req.session.userid = Number(target.id);
    await req.session.save();
    return res.status(200).json({ success: true, username: target.name });
  }

  return res.status(400).json({ success: false, error: "Unknown step" });
}

export default withSessionRoute(handler);
