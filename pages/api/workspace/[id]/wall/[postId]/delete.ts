import prisma from "@/utils/database";
import { sessionRoute, fail, intParam } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { deleteWallImage } from "@/lib/wall/images";

/**
 * Delete a post. Rewritten for Crewbase.
 * DELETE → { success }
 * You can delete your own posts. Deleting other people's needs Delete wall posts.
 */
export default sessionRoute({
  DELETE: async ({ req, res, workspaceId, userId, access }) => {
    const postId = intParam(req.query.postId, "post", 1, 2147483647);
    const post = await prisma.wallPost.findFirst({
      where: { id: postId, workspaceGroupId: BigInt(workspaceId) },
      select: { id: true, authorId: true, image: true, content: true },
    });
    if (!post) fail(404, "Post not found");
    const own = post!.authorId === userId;
    if (!own && !access.isAdmin && !access.permissions.has("delete_wall_posts")) fail(403, "You can only delete your own posts");
    await prisma.wallPost.delete({ where: { id: postId } });
    await deleteWallImage(post!.image);
    await audit(workspaceId, userId, "wall.post.delete", `wallpost:${postId}`, {
      id: postId,
      own,
      content: post!.content.length > 100 ? `${post!.content.slice(0, 100)}…` : post!.content,
    });
    return res.status(200).json({ success: true });
  },
});
