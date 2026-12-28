import prisma from "@/utils/database";
import { sessionRoute, fail, intParam } from "@/lib/sessions/route";
import { listPosts } from "@/lib/wall/feed";

/**
 * React to a post. Rewritten for Crewbase.
 * POST { emoji } → { success, reactions }
 * One reaction per person per post: the same emoji again takes it away, a
 * different one swaps it. Needs React on wall.
 */
const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})/u;

export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      if (!access.isAdmin && !access.permissions.has("react_wall")) fail(403, "You can't react on the wall");
      const postId = intParam(req.query.postId, "post", 1, 2147483647);
      const emoji = typeof req.body?.emoji === "string" ? req.body.emoji.trim() : "";
      if (!emoji || emoji.length > 16 || !EMOJI.test(emoji)) fail(400, "Pick an emoji");

      const post = await prisma.wallPost.findFirst({ where: { id: postId, workspaceGroupId: BigInt(workspaceId) }, select: { id: true } });
      if (!post) fail(404, "Post not found");

      const existing = await prisma.wallPostReaction.findUnique({
        where: { wallPostId_userId: { wallPostId: postId, userId } },
        select: { id: true, emoji: true },
      });
      if (existing && existing.emoji === emoji) await prisma.wallPostReaction.delete({ where: { id: existing.id } });
      else if (existing) await prisma.wallPostReaction.update({ where: { id: existing.id }, data: { emoji } });
      else await prisma.wallPostReaction.create({ data: { wallPostId: postId, userId, emoji } });

      const { posts } = await listPosts(workspaceId, userId, { ids: [postId] });
      return res.status(200).json({ success: true, reactions: posts[0]?.reactions ?? [] });
    },
  },
  { rateLimit: { max: 60, windowMs: 60_000 } }
);
