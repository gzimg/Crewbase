import prisma from "@/utils/database";
import { sessionRoute, fail, userIdParam, textParam } from "@/lib/sessions/route";

/**
 * A member's profile card: intro message and favourite song.
 * GET ?userId= → { success, profile }   (members of this workspace only)
 * PUT/PATCH { introMessage?, trackId?, trackName?, artistName?, artwork?, previewUrl? } → your own card
 */
const SELECT = {
  userId: true,
  introMessage: true,
  trackId: true,
  trackName: true,
  artistName: true,
  artwork: true,
  previewUrl: true,
  joinDate: true,
  user: { select: { username: true, displayName: true, picture: true } },
} as const;

const shape = (m: any) => ({
  userId: m.userId.toString(),
  username: m.user.username,
  displayName: m.user.displayName,
  picture: m.user.picture,
  introMessage: m.introMessage,
  trackId: m.trackId,
  trackName: m.trackName,
  artistName: m.artistName,
  artwork: m.artwork,
  previewUrl: m.previewUrl,
  joinDate: m.joinDate,
});

/** Song artwork and previews must be normal https links (no other schemes). */
function httpsUrl(v: unknown, name: string): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  const s = String(v).trim();
  if (s.length > 1000) fail(400, `${name} link is too long`);
  try {
    const u = new URL(s);
    if (u.protocol !== "https:") throw new Error();
  } catch {
    fail(400, `${name} must be an https:// link`);
  }
  return s;
}

const optText = (v: unknown, name: string, max: number) => (v === undefined ? undefined : textParam(v, name, max, false) || null);

async function update({ req, res, workspaceId, userId }: any) {
  const b = req.body || {};
  const data = {
    introMessage: optText(b.introMessage, "Intro", 500),
    trackId: optText(b.trackId === null || b.trackId === undefined ? b.trackId : String(b.trackId), "Track", 100),
    trackName: optText(b.trackName, "Song name", 200),
    artistName: optText(b.artistName, "Artist", 200),
    artwork: httpsUrl(b.artwork, "Artwork"),
    previewUrl: httpsUrl(b.previewUrl, "Preview"),
  };
  const member = await prisma.workspaceMember.findUnique({ where: { workspaceGroupId_userId: { workspaceGroupId: workspaceId, userId } }, select: { userId: true } });
  if (!member) fail(404, "You are not a member of this workspace");
  const updated = await prisma.workspaceMember.update({
    where: { workspaceGroupId_userId: { workspaceGroupId: workspaceId, userId } },
    data,
    select: SELECT,
  });
  const { joinDate, ...profile } = shape(updated);
  return res.status(200).json({ success: true, profile });
}

export default sessionRoute(
  {
    GET: async ({ req, res, workspaceId, userId }) => {
      const target = req.query.userId ? userIdParam(req.query.userId) : userId;
      const member = await prisma.workspaceMember.findUnique({
        where: { workspaceGroupId_userId: { workspaceGroupId: workspaceId, userId: target } },
        select: SELECT,
      });
      if (!member) fail(404, "Member not found");
      return res.status(200).json({ success: true, profile: shape(member) });
    },
    PUT: update,
    PATCH: update,
  },
  { rateLimit: { max: 20, windowMs: 60_000 } }
);
