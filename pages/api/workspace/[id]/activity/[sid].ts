import axios from "axios";
import prisma from "@/utils/database";
import { sessionRoute, fail, uuidParam } from "@/lib/sessions/route";
import { toJson } from "@/lib/sessions/queries";
import { fetchUniverseInfo } from "@/utils/roblox";

/**
 * One activity session, with the game's name and picture.
 * GET → { success, message: session, universe?: { name, thumbnail } }
 * Your own sessions, or anyone's with "view_activity". Only sessions from this workspace.
 * (Firefli didn't check the workspace, and only looked at your first role.)
 */
export default sessionRoute({
  GET: async ({ req, res, workspaceId, userId, access }) => {
    const session = await prisma.activitySession.findFirst({
      where: { id: uuidParam(req.query.sid, "session"), workspaceGroupId: workspaceId },
    });
    if (!session) fail(404, "Session not found");
    const own = session!.userId === userId;
    if (!own && !access.isAdmin && !access.permissions.has("view_activity")) fail(403, "You can't see other people's activity");

    const message = toJson(session);
    if (!session!.universeId) return res.status(200).json({ success: true, message });
    try {
      const [infoList, thumbs] = await Promise.all([
        fetchUniverseInfo(Number(session!.universeId)) as Promise<any[]>,
        axios.get(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${session!.universeId}&size=768x432&format=Png&isCircular=false`, { timeout: 8000 }),
      ]);
      return res.status(200).json({
        success: true,
        message,
        universe: { name: infoList?.[0]?.name || "Unknown game", thumbnail: thumbs.data?.data?.[0]?.thumbnails?.[0]?.imageUrl || null },
      });
    } catch {
      return res.status(200).json({ success: true, message });
    }
  },
});
