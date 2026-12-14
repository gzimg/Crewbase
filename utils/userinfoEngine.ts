import NodeCache from "node-cache";
import { getRobloxUsername, getRobloxThumbnail, getRobloxDisplayName } from "@/utils/roblox";
import prisma from "@/utils/database";

// Good answers from Roblox are kept for 6 hours. When Roblox can't be reached we
// fall back to the name saved in our database, and only remember that for a
// minute, so a short Roblox outage doesn't leave "Unknown User" stuck everywhere.
const usernames = new NodeCache({ stdTTL: 6 * 60 * 60 });
const displaynames = new NodeCache({ stdTTL: 6 * 60 * 60 });
const UNKNOWN = "Unknown User";

async function savedName(userId: number | bigint) {
	try {
		return await prisma.user.findUnique({
			where: { userid: BigInt(userId) },
			select: { username: true, displayName: true },
		});
	} catch {
		return null;
	}
}

export async function getUsername(userId: number | bigint) {
	const cachedUsername = usernames.get(Number(userId));
	if (cachedUsername) return cachedUsername as string;

	const username = await getRobloxUsername(Number(userId));
	if (username && username !== UNKNOWN) {
		usernames.set(Number(userId), username);
		return username as string;
	}
	const saved = await savedName(userId);
	const fallback = saved?.username || username || UNKNOWN;
	usernames.set(Number(userId), fallback, 60);
	return fallback as string;
}

export function getThumbnail(userId: number | bigint): string {
  return `/api/workspace/[id]/avatar/${userId}`;
}

export async function getDisplayName(userId: number | bigint): Promise<string> {
	const cachedDisplayName = displaynames.get(Number(userId));
	if (cachedDisplayName) return cachedDisplayName as string;

	const displayName = await getRobloxDisplayName(Number(userId));
	if (displayName && displayName !== UNKNOWN) {
		displaynames.set(Number(userId), displayName);
		return displayName as string;
	}
	const saved = await savedName(userId);
	const fallback = saved?.displayName || saved?.username || displayName || UNKNOWN;
	displaynames.set(Number(userId), fallback, 60);
	return fallback as string;
}

export { getRobloxUsername };
