import axios from "axios";
import prisma from "@/utils/database";
import { sessionRoute, fail } from "@/lib/sessions/route";

/**
 * A Roblox game's thumbnail for session cards. GET ?placeId= → { success, thumbnailUrl }
 * Accepts a place ID or a universe ID. Results are kept for a day.
 */
const DAY = 24 * 3600_000;
const opts = { timeout: 8000, validateStatus: () => true };

async function thumbnailFor(universeId: string | number): Promise<string | undefined> {
  const r = await axios.get(
    `https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${universeId}&size=768x432&format=Png&isCircular=false`,
    opts
  );
  const t = r.data?.data?.[0]?.thumbnails?.[0];
  return t?.state === "Completed" ? t.imageUrl : undefined;
}

export default sessionRoute({
  GET: async ({ req, res }) => {
    const placeId = String(req.query.placeId || "");
    if (!/^\d{1,20}$/.test(placeId)) fail(400, "Invalid placeId");

    const db = prisma as any;
    const cached = await db.thumbnails.findUnique({ where: { placeId: BigInt(placeId) } }).catch(() => null);
    if (cached && Date.now() - new Date(cached.updatedAt).getTime() < DAY) {
      res.setHeader("Cache-Control", "private, max-age=3600");
      return res.status(200).json({ success: true, thumbnailUrl: cached.imageUrl });
    }

    try {
      let universeId: number | undefined;
      let url = await thumbnailFor(placeId);
      if (url) universeId = Number(placeId);
      else {
        const u = await axios.get(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`, opts);
        universeId = u.data?.universeId;
        if (universeId) url = await thumbnailFor(universeId);
      }
      if (!url) {
        if (cached?.imageUrl) return res.status(200).json({ success: true, thumbnailUrl: cached.imageUrl });
        return res.status(404).json({ success: false, error: "Thumbnail not found" });
      }
      const data = { universeId: universeId ? BigInt(universeId) : null, imageUrl: url };
      db.thumbnails
        .upsert({ where: { placeId: BigInt(placeId) }, update: { ...data, updatedAt: new Date() }, create: { placeId: BigInt(placeId), ...data } })
        .catch(() => {});
      res.setHeader("Cache-Control", "private, max-age=3600");
      return res.status(200).json({ success: true, thumbnailUrl: url });
    } catch {
      if (cached?.imageUrl) return res.status(200).json({ success: true, thumbnailUrl: cached.imageUrl });
      return res.status(502).json({ success: false, error: "Couldn't reach Roblox for the thumbnail" });
    }
  },
});
