// Next.js API route support: https://nextjs.org/docs/api-routes/introduction
import type { NextApiRequest, NextApiResponse } from 'next'
import prisma from '@/utils/database';
import { withSessionRoute } from '@/lib/withSession'
import { getUsername, getThumbnail, getDisplayName } from '@/utils/userinfoEngine'
import { getSiteRoleLists } from '@/utils/siteRoles'

type User = {
	userId: number
	username: string
	canMakeWorkspace: boolean
	displayname: string
	thumbnail: string
	registered: boolean
	birthdayDay?: number | null
	birthdayMonth?: number | null
	isOwner: boolean
	siteRole: 'admin' | 'staff' | null
}

type Data = {
	success: boolean
	error?: string
	user?: User
	workspaces?: { 
		groupId: number
		groupThumbnail: string
		groupName: string
		ownerId: number | null
	}[]
}

// Simple in-memory cache to prevent excessive database queries
const userCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_DURATION = 30000; // 30 seconds

setInterval(() => {
	const now = Date.now();
	for (const [key, value] of userCache.entries()) {
		if (now - value.timestamp > CACHE_DURATION) {
			userCache.delete(key);
		}
	}
}, 60000); // Clean every minute

export default withSessionRoute(handler);

export async function handler(
	req: NextApiRequest,
	res: NextApiResponse<Data>
) {
	if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Method not allowed' })
	if (!await prisma.workspace.count()) return res.status(400).json({ success: false, error: 'Workspace not setup' })
	if (!req.session.userid) return res.status(401).json({ success: false, error: 'Not logged in' });
	
	const userId = req.session.userid;
	const cacheKey = `user_${userId}`;
	const now = Date.now();
	const cached = userCache.get(cacheKey);
	if (cached && (now - cached.timestamp) < CACHE_DURATION) {
		return res.status(200).json(cached.data);
	}

	const [dbuser, username, displayname] = await Promise.all([
		prisma.user.findUnique({
			where: { userid: BigInt(userId) },
			include: { roles: true }
		}),
		getUsername(userId),
		getDisplayName(userId)
	]);

	if (dbuser?.banned) {
		req.session.destroy();
		return res.status(401).json({ success: false, error: 'Your account has been suspended' });
	}
	// Anyone can create a workspace for a group they rank high enough in, within the
	// site's limits (Site admin → Site settings → Workspace creation)
	const { canCreateWorkspace } = await import('@/utils/siteSettings');
	const canMakeWorkspace = (await canCreateWorkspace(userId).catch(() => ({ allowed: false }))).allowed;

	let siteRole: 'admin' | 'staff' | null = null;
	if (dbuser?.isOwner) {
		siteRole = 'admin';
	} else {
		const lists = await getSiteRoleLists();
		const idStr = String(userId);
		siteRole = lists.admins.includes(idStr) ? 'admin' : lists.staff.includes(idStr) ? 'staff' : null;
	}

	// During maintenance, only site staff and admins can use the app
	{
		const { getSiteSettings } = await import('@/utils/siteSettings');
		const site = await getSiteSettings();
		if (site.maintenance.enabled && !siteRole) {
			return res.status(503).json({ success: false, error: 'maintenance' } as any);
		}
	}

	const user: User = {
		userId: userId,
		username,
		displayname,
		canMakeWorkspace,
		thumbnail: getThumbnail(userId),
		registered: dbuser?.registered || false,
		birthdayDay: dbuser?.birthdayDay ?? null,
		birthdayMonth: dbuser?.birthdayMonth ?? null,
		isOwner: dbuser?.isOwner || false,
		siteRole,
	}
	
	let roles: any[] = [];
	if (dbuser?.roles?.length) {
		roles = await Promise.all(
			dbuser.roles.map(async (role) => {
				const workspace = await prisma.workspace.findUnique({
					where: { groupId: role.workspaceGroupId },
					select: { groupName: true, groupLogo: true, lastSynced: true, ownerId: true }
				});
				
				return {
					groupId: Number(role.workspaceGroupId),
					groupThumbnail: workspace?.groupLogo,
					groupName: workspace?.groupName,
					ownerId: workspace?.ownerId ? Number(workspace.ownerId) : null,
				};
			})
		);
	}
	
	const response = { success: true, user, workspaces: roles };
	userCache.set(cacheKey, { data: response, timestamp: now });
	
	res.status(200).json(response);
	setImmediate(async () => {
		try {
			// Don't overwrite a saved name with "Unknown User" when Roblox can't be reached
			const freshName = await getUsername(userId);
			const nameUpdate = freshName && freshName !== 'Unknown User' ? { username: freshName } : {};
			await prisma.user.upsert({
				where: {
					userid: BigInt(userId)
				},
				update: {
					picture: getThumbnail(userId),
					...nameUpdate,
					registered: true
				},
				create: {
					userid: BigInt(userId),
					picture: getThumbnail(userId),
					...nameUpdate,
					registered: true
				}
			});
			userCache.delete(cacheKey);
		} catch (error) {
			console.error('Error updating user info:', error);
		}
	});
}
