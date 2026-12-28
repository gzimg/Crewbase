import prisma from "@/utils/database";
import { getGroupRoles } from "@/utils/roblox";

/**
 * Reading the wall. Written for Crewbase.
 *
 * Posts come 20 at a time, newest first, and never include photo data: a post
 * with a photo just gets a link to it. Reactions come grouped by emoji, with
 * whether you reacted and the first few names (for the tooltip).
 */
export const PAGE_SIZE = 20;

export type WallReaction = { emoji: string; count: number; mine: boolean; names: string[] };
export type WallAuthor = {
  userid: string;
  username: string | null;
  picture: string | null;
  rankName: string | null;
  departments: { id: string; name: string; color: string | null }[];
};
export type WallPostView = {
  id: number;
  content: string;
  createdAt: string;
  imageUrl: string | null;
  author: WallAuthor;
  reactions: WallReaction[];
};

// Group rank names change rarely; keep them for 10 minutes per group
const rankCache = new Map<number, { at: number; byId: Map<number, string>; byRank: Map<number, string> }>();
async function rankNames(groupId: number) {
  const hit = rankCache.get(groupId);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit;
  const roles = await getGroupRoles(groupId).catch(() => [] as any[]);
  const entry = {
    at: Date.now(),
    byId: new Map<number, string>(roles.map((r: any) => [Number(r.id), r.name])),
    byRank: new Map<number, string>(roles.map((r: any) => [Number(r.rank), r.name])),
  };
  if (roles.length) rankCache.set(groupId, entry);
  return entry;
}

export async function listPosts(workspaceId: number, viewerId: bigint, opts: { before?: number; ids?: number[]; limit?: number } = {}) {
  const limit = Math.min(50, Math.max(1, opts.limit ?? PAGE_SIZE));
  const where: any = { workspaceGroupId: BigInt(workspaceId) };
  if (opts.ids) where.id = { in: opts.ids };
  else if (opts.before) where.id = { lt: opts.before };

  const posts = await prisma.wallPost.findMany({
    where,
    orderBy: { id: "desc" },
    take: opts.ids ? undefined : limit + 1,
    select: {
      id: true,
      content: true,
      createdAt: true,
      author: {
        select: {
          userid: true,
          username: true,
          picture: true,
          ranks: { where: { workspaceGroupId: BigInt(workspaceId) }, select: { rankId: true } },
          workspaceMemberships: {
            where: { workspaceGroupId: workspaceId },
            select: { departmentMembers: { select: { department: { select: { id: true, name: true, color: true } } } } },
          },
        },
      },
      reactions: { select: { emoji: true, userId: true, user: { select: { username: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
  const hasMore = !opts.ids && posts.length > limit;
  const page = hasMore ? posts.slice(0, limit) : posts;

  // Which of these have a photo, without loading the photos themselves
  const withPhoto = page.length
    ? new Set((await prisma.wallPost.findMany({ where: { id: { in: page.map((p) => p.id) }, image: { not: null } }, select: { id: true } })).map((p) => p.id))
    : new Set<number>();
  const ranks = page.length ? await rankNames(workspaceId) : null;

  const views: WallPostView[] = page.map((p) => {
    const stored = p.author.ranks[0] ? Number(p.author.ranks[0].rankId) : null;
    const rankName = stored === null || !ranks ? null : (stored > 255 ? ranks.byId.get(stored) : ranks.byRank.get(stored)) ?? null;
    const groups = new Map<string, WallReaction>();
    for (const r of p.reactions) {
      const g = groups.get(r.emoji) || { emoji: r.emoji, count: 0, mine: false, names: [] };
      g.count++;
      if (r.userId === viewerId) g.mine = true;
      if (g.names.length < 8 && r.user?.username) g.names.push(r.user.username);
      groups.set(r.emoji, g);
    }
    return {
      id: p.id,
      content: p.content,
      createdAt: p.createdAt.toISOString(),
      imageUrl: withPhoto.has(p.id) ? `/api/workspace/${workspaceId}/wall/${p.id}/image` : null,
      author: {
        userid: String(p.author.userid),
        username: p.author.username,
        picture: p.author.picture ? p.author.picture.replace("[id]", String(workspaceId)) : null,
        rankName,
        departments: p.author.workspaceMemberships[0]?.departmentMembers.map((d) => d.department) ?? [],
      },
      reactions: Array.from(groups.values()).sort((a, b) => b.count - a.count),
    };
  });
  return { posts: views, nextBefore: hasMore ? page[page.length - 1].id : null };
}
