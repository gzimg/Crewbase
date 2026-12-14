import type { NextApiRequest, NextApiResponse } from "next";

/** Whether "Continue with Discord" is available on this site. */
export default function handler(_req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "public, max-age=300");
  return res.status(200).json({ enabled: !!(process.env.DISCORD_BOT_APPLICATION_ID && process.env.DISCORD_CLIENT_SECRET) });
}
