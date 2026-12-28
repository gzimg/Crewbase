import prisma from "@/utils/database";
import { sessionRoute, fail, intParam } from "@/lib/sessions/route";
import { wallImageSource } from "@/lib/wall/images";

/**
 * A wall post's photo, for members of the workspace. New in Crewbase.
 * Sends a short-lived private link (with file storage) or the photo itself.
 */
export default sessionRoute({
  GET: async ({ req, res, workspaceId }) => {
    const postId = intParam(req.query.postId, "post", 1, 2147483647);
    const post = await prisma.wallPost.findFirst({
      where: { id: postId, workspaceGroupId: BigInt(workspaceId) },
      select: { image: true },
    });
    if (!post?.image) fail(404, "Photo not found");
    const src = await wallImageSource(post!.image!);
    res.setHeader("X-Content-Type-Options", "nosniff");
    if ("redirect" in src) {
      res.setHeader("Cache-Control", "private, max-age=300");
      return res.redirect(302, src.redirect);
    }
    if (!/^image\/(jpeg|png|webp|gif)$/.test(src.type)) fail(404, "Photo not found");
    res.setHeader("Content-Type", src.type);
    res.setHeader("Cache-Control", "private, max-age=86400");
    return res.status(200).send(src.body);
  },
});
