/**
 * Input checks for moderation cases and evidence. Written for Crewbase.
 * Each function returns an error message, or null when the value is fine.
 */
export const CASE_ACTIONS = ["warning", "kick", "temp_ban", "perm_ban"] as const;
export const EDITABLE_STATUSES = ["open", "resolved"] as const; // "revoked" only via the Revoke button

export const LIMITS = { reason: 500, description: 5000, notes: 5000, publicNote: 1000, fileName: 200, evidenceDescription: 1000, url: 2000, places: 50 };

export function textError(value: unknown, label: string, max: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return `${label} must be text`;
  if (value.length > max) return `${label} can be up to ${max} characters`;
  return null;
}

/** A ban end date: a real date in the future, at most 10 years away. */
export function expiryError(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  const d = new Date(value as any);
  if (isNaN(d.getTime())) return "That ban end date isn't a real date";
  if (d.getTime() <= Date.now()) return "A temporary ban has to end in the future";
  if (d.getTime() > Date.now() + 10 * 365 * 86400_000) return "Use a permanent ban for anything over 10 years";
  return null;
}

export function robloxIdError(value: unknown): string | null {
  const s = String(value ?? "");
  return /^\d{1,19}$/.test(s) && BigInt(s) > BigInt(0) ? null : "That Roblox user ID isn't valid";
}

/** Evidence links must be ordinary web links. Blocks javascript:, data: and the like. */
export function linkError(value: unknown): string | null {
  if (typeof value !== "string" || value.length > LIMITS.url) return "Paste a link starting with https://";
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "Evidence links must start with https://";
    return null;
  } catch {
    return "Paste a link starting with https://";
  }
}

/** For showing stored links: anything that isn't a web link or one of our own evidence files becomes unclickable. */
export function safeEvidenceUrl(url: string): string {
  if (url.startsWith("/api/evidence/")) return url;
  return linkError(url) ? "#" : url;
}
