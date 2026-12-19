import type { NextApiRequest, NextApiResponse } from "next"
import { withPermissionCheck } from "@/utils/permissionsManager"
import prisma from "@/utils/database"
import crypto from "crypto"
import { hashApiKey } from "@/utils/api-auth"
import { logAudit } from "@/utils/logs"

type Data = {
	success: boolean
	error?: string
	apiKey?: {
		id: string
		name: string
		key: string
		expiresAt: Date | null
	}
}

export default withPermissionCheck(handler, "manage_apikeys")

export async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
	if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed" })
	if (!req.session.userid) return res.status(401).json({ success: false, error: "Not authenticated" })
	if (!req.query.id) return res.status(400).json({ success: false, error: "Missing workspace ID" })

	const workspaceId = Number.parseInt(req.query.id as string)
	const name = typeof req.body?.name === "string" ? req.body.name.trim() : ""
	const expiresIn = req.body?.expiresIn ?? "never"
	if (name.length > 60) return res.status(400).json({ success: false, error: "Keep the name under 60 characters" })
	if (!["never", "30days", "90days", "1year"].includes(expiresIn)) return res.status(400).json({ success: false, error: "Pick when the key expires" })

	if (!name) return res.status(400).json({ success: false, error: "Give the key a name" })

	try {
		const apiKeyCount = await prisma.apiKey.count({
			where: { workspaceGroupId: workspaceId },
		})
		// API keys depend on the workspace's Crewbase plan
		const { getPlanDefinition, planUpgradeError } = await import("@/utils/plans")
		const { def } = await getPlanDefinition(workspaceId)
		if (!def.features.includes("api")) {
			return res.status(403).json(planUpgradeError("The public API") as any)
		}
		const keyLimit = Math.min(def.limits.apiKeys, 50)
		if (apiKeyCount >= keyLimit) {
			return res.status(400).json({ success: false, error: `This workspace’s ${def.name} plan allows up to ${keyLimit} API key${keyLimit === 1 ? "" : "s"}` })
		}

		// Generate a secure API key
		const apiKeyValue = `crewbase_${crypto.randomBytes(32).toString("hex")}`

		// Calculate expiration date if provided
		let expiresAt = null
		if (expiresIn && expiresIn !== "never") {
			const now = new Date()
			switch (expiresIn) {
				case "30days":
					expiresAt = new Date(now.setDate(now.getDate() + 30))
					break
				case "90days":
					expiresAt = new Date(now.setDate(now.getDate() + 90))
					break
				case "1year":
					expiresAt = new Date(now.setFullYear(now.getFullYear() + 1))
					break
			}
		}

		const apiKey = await prisma.apiKey.create({
		data: {
			id: crypto.randomUUID(),
			name,
			// Only a fingerprint is stored; the full key is shown once, in the reply below
			key: hashApiKey(apiKeyValue),
			expiresAt,
			workspaceGroupId: workspaceId,
			createdById: req.session.userid,
		},
		})

		logAudit(workspaceId, Number(req.session.userid), "settings.apikeys.create", `apikey:${apiKey.id}`, { name }).catch(() => {})
		return res.status(200).json({
			success: true,
			apiKey: {
				id: apiKey.id,
				name: apiKey.name,
				key: apiKeyValue,
				expiresAt: apiKey.expiresAt,
			},
		})
	} catch (error) {
		console.error("Error creating API key:", error)
		return res.status(500).json({ success: false, error: "Failed to create API key" })
	}
}
