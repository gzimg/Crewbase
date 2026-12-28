import { sessionRoute, intParam } from "@/lib/sessions/route";
import { listPosts } from "@/lib/wall/feed";

/**
 * The wall, 20 posts at a time. Written for Crewbase.
 * GET ?before=<postId> → { success, posts, nextBefore }
 * Any member of the workspace can read the wall.
 */
export default sessionRoute({
  GET: async ({ req, res, workspaceId, userId }) => {
    const before = req.query.before ? intParam(req.query.before, "before", 1, 2147483647) : undefined;
    const page = await listPosts(workspaceId, userId, { before });
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).json({ success: true, ...page });
  },
});
