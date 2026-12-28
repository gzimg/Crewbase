import crypto from "crypto";
import sharp from "sharp";
import { put, del, issueSignedToken, presignUrl } from "@vercel/blob";
import { fail } from "@/lib/sessions/route";

/**
 * Photos on the wall. Written for Crewbase.
 *
 * Every photo is checked and re-drawn (which strips anything hidden inside it),
 * shrunk to at most 1600px wide and saved as WebP. With file storage set up
 * (BLOB_READ_WRITE_TOKEN) it's kept as a private file and the post only stores
 * "blob:<path>". Without it, the photo is kept in the post as before.
 * Firefli kept every photo inside the database, so each visit to the wall pulled
 * all of them out again.
 */
const MAX_UPLOAD = 8 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const useBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;

export async function prepareWallImage(dataUrl: unknown): Promise<Buffer> {
  if (typeof dataUrl !== "string") fail(400, "That photo couldn't be read");
  const m = (dataUrl as string).match(/^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m || !ALLOWED.has(m[1].toLowerCase())) fail(400, "Photos can be JPEG, PNG, WebP or GIF");
  const input = Buffer.from(m![2], "base64");
  if (input.length > MAX_UPLOAD) fail(400, "Photos can be up to 8 MB");
  try {
    const img = sharp(input, { animated: true, limitInputPixels: 40_000_000 });
    const meta = await img.metadata();
    if (!meta.format || !["jpeg", "png", "webp", "gif"].includes(meta.format)) fail(400, "Photos can be JPEG, PNG, WebP or GIF");
    return await img.rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch (e: any) {
    if (e?.status) throw e;
    fail(400, "That photo couldn't be read");
  }
  return Buffer.alloc(0);
}

/** Save a prepared photo. Returns what goes in the post's `image` field. */
export async function storeWallImage(workspaceId: number, webp: Buffer): Promise<string> {
  if (!useBlob()) return `data:image/webp;base64,${webp.toString("base64")}`;
  const pathname = `wall/${workspaceId}/${crypto.randomUUID()}.webp`;
  await put(pathname, webp, { access: "private", contentType: "image/webp", addRandomSuffix: false });
  return `blob:${pathname}`;
}

export async function deleteWallImage(stored: string | null | undefined) {
  if (!stored?.startsWith("blob:") || !useBlob()) return;
  await del(stored.slice(5)).catch(() => {});
}

/** Where the browser should load a photo from: a short-lived private link, or the photo itself. */
export async function wallImageSource(stored: string): Promise<{ redirect: string } | { body: Buffer; type: string }> {
  if (stored.startsWith("blob:")) {
    const pathname = stored.slice(5);
    const validUntil = Date.now() + 10 * 60_000;
    const token = await issueSignedToken({ pathname, operations: ["get"], validUntil });
    const { presignedUrl } = await presignUrl(token, { operation: "get", pathname, validUntil, access: "private" });
    return { redirect: presignedUrl };
  }
  const m = stored.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) fail(404, "Photo not found");
  return { body: Buffer.from(m![2], "base64"), type: m![1] };
}
