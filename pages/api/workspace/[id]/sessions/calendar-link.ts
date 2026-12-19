import { sessionRoute } from "@/lib/sessions/route";
import { calendarToken, resetCalendarToken } from "@/lib/sessions/calendar";

/**
 * Your private calendar link for this workspace's sessions.
 * GET → { success, url, webcal }
 * POST { reset: true } → a new link; the old one stops working.
 */
function links(req: any, workspaceId: number, userId: bigint, token: string) {
  const base = (process.env.NEXTAUTH_URL || `https://${req.headers.host}`).replace(/\/$/, "");
  const url = `${base}/api/workspace/${workspaceId}/sessions/calendar/${userId}-${token}.ics`;
  return { url, webcal: url.replace(/^https?:/, "webcal:") };
}

export default sessionRoute(
  {
    GET: async ({ req, res, workspaceId, userId }) => {
      res.setHeader("Cache-Control", "private, no-store");
      return res.status(200).json({ success: true, ...links(req, workspaceId, userId, await calendarToken(workspaceId, userId)) });
    },
    POST: async ({ req, res, workspaceId, userId }) => {
      const token = req.body?.reset === true ? await resetCalendarToken(workspaceId, userId) : await calendarToken(workspaceId, userId);
      return res.status(200).json({ success: true, ...links(req, workspaceId, userId, token) });
    },
  },
  { rateLimit: { max: 5, windowMs: 60_000 } }
);
