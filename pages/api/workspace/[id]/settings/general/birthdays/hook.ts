import { getConfig, setConfig } from "@/utils/configEngine";
import { sessionRoute, fail } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";
import { requireAdmin } from "@/lib/workspace/admin";
import { cleanWebhook, maskWebhook } from "@/lib/workspace/webhooks";

/**
 * Birthday webhook. Rewritten for Crewbase.
 * GET   → { success, value: { enabled, url (hidden), saved } }   admins only
 * PATCH { enabled, url? } → { success }
 * Firefli sent the full webhook link to anyone signed in, and anyone with that link
 * can post in your Discord channel. Now only admins can see it, and only the start.
 * Leave url empty when saving to keep the link you already saved.
 */
export default sessionRoute({
  GET: async ({ res, workspaceId, access }) => {
    requireAdmin(access);
    const config = ((await getConfig("birthday_webhook", workspaceId)) || {}) as { enabled?: boolean; url?: string };
    return res.status(200).json({
      success: true,
      value: { enabled: !!config.enabled, url: maskWebhook(config.url), saved: !!config.url },
    });
  },
  PATCH: async ({ req, res, workspaceId, userId, access }) => {
    requireAdmin(access);
    const { enabled, url } = req.body || {};
    if (typeof enabled !== "boolean") fail(400, "Choose whether birthday messages are on or off");
    const old = ((await getConfig("birthday_webhook", workspaceId)) || {}) as { url?: string };
    const keep = !url || (typeof url === "string" && url.includes("••"));
    const next = keep ? old.url || "" : cleanWebhook(url);
    if (enabled && !next) fail(400, "Add a Discord webhook link to turn birthday messages on");
    await setConfig("birthday_webhook", { enabled, url: next }, workspaceId);
    await audit(workspaceId, userId, "settings.birthdays.webhook", "workspace", { enabled, changedLink: !keep });
    return res.status(200).json({ success: true });
  },
});
