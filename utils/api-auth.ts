import crypto from "crypto"
import prisma from "@/utils/database"

/**
 * Public API keys. Crewbase stores only a fingerprint (SHA-256 hash) of each key, plus
 * its last four characters for display, as "hash:<sha256>:<last4>". The full key is
 * shown once when it's made and can't be read back, even from the database.
 * Keys saved in plain text by older versions still work and are switched to the
 * hashed form the first time they're used.
 */
export function hashApiKey(raw: string): string {
  return `hash:${crypto.createHash("sha256").update(raw, "utf8").digest("hex")}:${raw.slice(-4)}`
}

export function maskStoredKey(stored: string): string {
  const last4 = stored.startsWith("hash:") ? stored.split(":")[2] || "" : stored.slice(-4)
  return `****${last4}`
}

// Validate API key for a given workspace
export async function validateApiKey(apiKey: string, workspaceId: string | number) {
  // New keys start with "crewbase_". Keys made before the rename start with "firefli_"
  // and keep working.
  if (!apiKey || typeof apiKey !== "string" || apiKey.length > 200) return null
  if (!(apiKey.startsWith("crewbase_") || apiKey.startsWith("firefli_"))) return null

  const hashed = hashApiKey(apiKey)
  let key = await prisma.apiKey.findUnique({ where: { key: hashed } })
  let legacy = false
  if (!key) {
    key = await prisma.apiKey.findUnique({ where: { key: apiKey } })
    legacy = !!key
  }
  if (!key) return null

  if (key.expiresAt && new Date(key.expiresAt) < new Date()) return null

  const numericWorkspaceId = typeof workspaceId === "string" ? parseInt(workspaceId, 10) : workspaceId
  if (!numericWorkspaceId || key.workspaceGroupId !== BigInt(numericWorkspaceId)) return null

  // Non-blocking: note when it was used, and stop storing old keys in plain text
  prisma.apiKey
    .update({ where: { id: key.id }, data: legacy ? { lastUsed: new Date(), key: hashed } : { lastUsed: new Date() } })
    .catch(() => {})

  return key
}
