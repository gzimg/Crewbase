// Next.js API route support: https://nextjs.org/docs/api-routes/introduction
import type { NextApiRequest, NextApiResponse } from 'next'
import { fetchworkspace, getConfig, setConfig } from '@/utils/configEngine'
import prisma, { role } from '@/utils/database';
import { withSessionRoute } from '@/lib/withSession'
import { withPermissionCheck } from '@/utils/permissionsManager'
import { getUsername, getThumbnail, getDisplayName } from '@/utils/userinfoEngine'

type Data = {
	success: boolean
	error?: string
	permissions?: string[]
	workspace?: {
		groupId: number
		groupThumbnail: string
		groupName: string,
		roles: any[],
		yourRole: string | null,
		yourPermission: string[]
		isAdmin: boolean
		ownerId: number | null
		groupTheme: string,
		settings: {
			alliesEnabled: boolean
			policiesEnabled: boolean
			recommendationsEnabled: boolean
			moderationEnabled: boolean
			applicationsEnabled: boolean
		staffingEnabled?: boolean
			widgets: string[]
			hideEmpty: string[]
			layout?: Array<{
				i: string
				x: number
				y: number
				w: number
				h: number
				minW?: number
				minH?: number
				maxW?: number
				maxH?: number
			}>
		}
	}
}

export default withPermissionCheck(handler);

export async function handler(
	req: NextApiRequest,
	res: NextApiResponse<Data>
) {
	if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Method not allowed' })
	if (!req.session.userid) return res.status(401).json({ success: false, error: 'Not authenticated' });
	if (!req.query.id) return res.status(400).json({ success: false, error: 'Missing required fields' });

	// Load the workspace, the user and all settings at the same time (one round trip each)
	const groupIdNum = parseInt(req.query.id as string);
	const CONFIG_KEYS = ['theme', 'allies', 'policies', 'recommendations', 'moderation', 'applications', 'home', 'staffing'];
	const [workspace, user, configRows] = await Promise.all([
		prisma.workspace.findUnique({
			where: { groupId: groupIdNum },
			include: { roles: true },
		}),
		prisma.user.findFirst({
			where: { userid: BigInt(req.session.userid) },
			include: {
				roles: { where: { workspaceGroupId: groupIdNum } },
				workspaceMemberships: { where: { workspaceGroupId: groupIdNum } },
			},
		}),
		prisma.config.findMany({
			where: { workspaceGroupId: groupIdNum, key: { in: CONFIG_KEYS } },
			select: { key: true, value: true },
		}),
	]);
	if (!workspace) return res.status(404).json({ success: false, error: 'Not found' });
	if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
	const cfg = (key: string): any => configRows.find((c) => c.key === key)?.value ?? null;

	const groupName = workspace.groupName || 'Unknown Group';
	const groupLogo = workspace.groupLogo || '';
	const themeconfig = cfg('theme');
	const sessionTypes = ["shift", "training", "event", "other"];
	const sessionPermissions: Record<string, string> = {};
	
	sessionTypes.forEach(type => {
		const typeCapitalized = type.charAt(0).toUpperCase() + type.slice(1);
		sessionPermissions[`See ${typeCapitalized} Sessions`] = `sessions_${type}_see`;
		sessionPermissions[`Assign users to ${typeCapitalized} Sessions`] = `sessions_${type}_assign`;
		sessionPermissions[`Assign Self to ${typeCapitalized} Sessions`] = `sessions_${type}_claim`;
		sessionPermissions[`Create Unscheduled ${typeCapitalized} Sessions`] = `sessions_${type}_unscheduled`;
		sessionPermissions[`Create Scheduled ${typeCapitalized} Sessions`] = `sessions_${type}_scheduled`;
		sessionPermissions[`Manage ${typeCapitalized} Sessions`] = `sessions_${type}_manage`;
	});

	const permissions = {
		"View wall": "view_wall",
		"Post on wall": "post_on_wall",
		"React to wall posts": "react_wall",
		"Delete wall posts": "delete_wall_posts",
		"Add photos to wall posts": "add_wall_photos",
		...sessionPermissions,
		"View members": "view_members",
		"View directory": "view_directory",
		"Use saved views": "use_views",
		"Create views": "create_views",
		"Edit views": "edit_views",
		"Delete views": "delete_views",
		"Export views": "export_views",
		"Use mass actions": "use_mass_actions",
		"Create docs": "create_docs",
		"Edit docs": "edit_docs",
		"Delete docs": "delete_docs",
		"Create policies": "create_policies",
		"Edit policies": "edit_policies",
		"Delete policies": "delete_policies",
		"View compliance": "view_compliance",
		"Create notices": "create_notices",
		"Approve notices": "approve_notices",
		"Manage notices": "manage_notices",
		"Create quotas": "create_quotas",
		"Delete quotas": "delete_quotas",
		"Signoff custom quotas": "signoff_custom_quotas",
		"View member profiles": "view_member_profiles",
		"Edit member details": "edit_member_details",
		"Record notices": "record_notices",
		"Activity adjustments": "activity_adjustments",
		"View logbook": "view_logbook",
		"Logbook redact": "logbook_redact",
		"Logbook note": "logbook_note",
		"Logbook warning": "logbook_warning",
		"Logbook promotion": "logbook_promotion",
		"Logbook demotion": "logbook_demotion",
		"Logbook termination": "logbook_termination",
		"Logbook resignation": "logbook_resignation",
		"Rank users": "rank_users",
		"Create alliances": "create_alliances",
		"Delete alliances": "delete_alliances",
		"Represent alliance": "represent_alliance",
		"Edit alliance details": "edit_alliance_details",
		"Add alliance notes": "add_alliance_notes",
		"Edit alliance notes": "edit_alliance_notes",
		"Delete alliance notes": "delete_alliance_notes",
		"Add alliance visits": "add_alliance_visits",
		"Edit alliance visits": "edit_alliance_visits",
		"Delete alliance visits": "delete_alliance_visits",
		"View moderation": "view_moderation",
		"Create moderation cases": "create_moderation_cases",
		"Edit moderation cases": "edit_moderation_cases",
		"Delete moderation cases": "delete_moderation_cases",
		"Execute punishments": "execute_punishments",
		"Revoke punishments": "revoke_punishments",
		"Upload evidence": "upload_evidence",
		"Delete evidence": "delete_evidence",
		"Admin (Manage workspace)": "admin",
		"Reset activity": "reset_activity",
		"View audit logs": "view_audit_logs",
		"Create API keys": "manage_apikeys",
		"Manage features": "manage_features",
		"Workspace customisation": "workspace_customisation",
	};	
	
	const membership = user.workspaceMemberships[0];
	const isAdmin = membership?.isAdmin || false;
	
	res.status(200).json({ success: true, permissions: Array.from(new Set(user.roles.flatMap((r: any) => r.permissions || []))), workspace: {
		groupId: Number(workspace.groupId),
		groupThumbnail: groupLogo,
		groupName: groupName,
		yourPermission: isAdmin
			? Object.values(permissions)
			: Array.from(new Set([...user.roles.flatMap((r: any) => r.permissions || []), ...(await (await import('@/utils/departments')).departmentPermissions(groupIdNum, user.userid, user.roles.map((r: any) => String(r.id))))])),
		isAdmin,
		ownerId: workspace.ownerId ? Number(workspace.ownerId) : null,
		groupTheme: themeconfig,
		roles: workspace.roles.map(r => ({ ...r, workspaceGroupId: Number(r.workspaceGroupId) })),
		yourRole: user.roles[0]?.id ?? null,
		settings: {
			alliesEnabled: cfg('allies')?.enabled || false,
			policiesEnabled: cfg('policies')?.enabled || false,
			recommendationsEnabled: cfg('recommendations')?.enabled || false,
			moderationEnabled: cfg('moderation')?.enabled || false,
			applicationsEnabled: cfg('applications')?.enabled || false,
			// Staffing is on unless a workspace turns it off
			staffingEnabled: cfg('staffing')?.enabled !== false,
			widgets: cfg('home')?.widgets || [],
			layout: cfg('home')?.layout || undefined,
			hideEmpty: cfg('home')?.hideIfEmpty || []
		}
	} })
}
