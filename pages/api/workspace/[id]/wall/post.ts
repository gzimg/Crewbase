import prisma from "@/utils/database";
import { sessionRoute, fail } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { listPosts } from "@/lib/wall/feed";
import { prepareWallImage, storeWallImage } from "@/lib/wall/images";

/**
 * Post on the wall. Rewritten for Crewbase.
 * POST { content?, image? (data URL) } → { success, post }
 * Needs Post on wall; a photo also needs Add wall photos (from any of your roles).
 * Text is plain (Markdown is shown safely), up to 4000 characters.
 */
export const config = { api: { bodyParser: { sizeLimit: "12mb" } } };

const can = (access: any, p: string) => access.isAdmin || access.permissions.has(p);

export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, userId, access }) => {
      if (!can(access, "post_on_wall")) fail(403, "You can't post on the wall");
      const raw = typeof req.body?.content === "string" ? req.body.content : "";
      // Drop control characters, keep line breaks
      const content = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
      const image = req.body?.image;
      if (!content && !image) fail(400, "Write something or add a photo");
      if (content.length > 4000) fail(400, "Posts can be up to 4000 characters");

      let stored: string | null = null;
      if (image) {
        if (!can(access, "add_wall_photos")) fail(403, "You can't add photos to the wall");
        const webp = await prepareWallImage(image);
        stored = await storeWallImage(workspaceId, webp);
      }

      const created = await prisma.wallPost.create({
        data: { content, image: stored, authorId: userId, workspaceGroupId: BigInt(workspaceId) },
        select: { id: true },
      });
      await audit(workspaceId, userId, "wall.post.create", `wallpost:${created.id}`, {
        content: content.length > 100 ? `${content.slice(0, 100)}…` : content,
        hasImage: !!stored,
      });
      const { posts } = await listPosts(workspaceId, userId, { ids: [created.id] });
      return res.status(200).json({ success: true, post: posts[0] });
    },
  },
  { rateLimit: { max: 12, windowMs: 60_000 } }
);
