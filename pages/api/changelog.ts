import type { NextApiRequest, NextApiResponse } from "next";
import { getChangelog } from "@/utils/siteSettings";

/**
 * Crewbase's own updates for the in-app "What's new" panels: the release notes
 * that ship with each update plus anything site admins post themselves.
 * (Firefli's version of this route loaded Firefli's changelog from Firefli's server.)
 */
const COLORS: Record<string, string> = { new: "#16a34a", improved: "#2563eb", fixed: "#d97706" };
const LABELS: Record<string, string> = { new: "New", improved: "Improved", fixed: "Fixed" };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  try {
    const entries = await getChangelog();
    res.setHeader("Cache-Control", "public, max-age=60");
    return res.status(200).json(
      entries.slice(0, 30).map((e: any) => ({
        title: e.title,
        pubDate: e.at,
        content: e.body || "",
        version: null,
        link: "/changelog",
        categories: e.tag && LABELS[e.tag] ? [{ name: LABELS[e.tag], color: COLORS[e.tag] }] : [],
      }))
    );
  } catch {
    return res.status(200).json([]);
  }
}
