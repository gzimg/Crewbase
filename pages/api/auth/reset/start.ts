import type { NextApiRequest, NextApiResponse } from "next";
import { withSessionRoute } from "@/lib/withSession";
import prisma from "@/utils/database";
import bcryptjs from "bcryptjs";
import { getRobloxUserId } from "@/utils/roblox";

export default withSessionRoute(async (req: NextApiRequest, res: NextApiResponse) => {
	if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed" });

	const { username } = req.body;
	if (!username) return res.status(400).json({ success: false, error: "Missing username" });

	if (typeof username !== "string" || !/^[A-Za-z0-9_]{3,20}$/.test(username)) return res.status(400).json({ success: false, error: "Enter your Roblox username" });
	const authid = await getRobloxUserId(username).catch(() => null) as number | undefined;
	if (!authid) return res.status(404).json({ success: false, error: "Roblox user not found" });
	// Crewbase: look the account up by its Roblox ID, not the saved username (which can be out of date)
	const existingUser = await prisma.userInfo.findUnique({ where: { userid: BigInt(authid) }, select: { userid: true } });
	if (!existingUser) return res.status(400).json({ success: false, error: "That Roblox account doesn't have a Crewbase password to reset" });

	const array = ["📋", "🎉", "🎂", "📆", "✔️", "📃", "👍", "➕", "📢", "🐒", "🐴", "🐑", "🐘", "🐼", "🐧", "🐦", "🐤", "🐥", "🐣", "🐔", "🐍", "🐢", "🐛", "🐝", "🐜"];
	const verificationCode = `🤖${Array.from({ length: 11 }, () => array[Math.floor(Math.random() * array.length)]).join("")}`;

	req.session.verification = {
		userid: authid,
		verificationCode,
		isReset: true as boolean,
		// Crewbase: codes expire after 30 minutes
		expiresAt: Date.now() + 30 * 60_000,
	};
	await req.session.save();
	res.status(200).json({ success: true, code: verificationCode });
});
