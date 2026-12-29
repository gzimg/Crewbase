import { getConfig, setConfig } from "@/utils/configEngine";
import { sessionRoute, fail } from "@/lib/sessions/route";
import { audit } from "@/lib/sessions/log";

/**
 * Turn the Docs area on or off. Rewritten for Crewbase.
 * GET → { success, value: { enabled } }
 * PATCH { enabled: boolean } → { success }   needs Manage features
 */
export default sessionRoute({
  GET: async ({ res, workspaceId }) => {
    const config = await getConfig("guides", workspaceId);
    return res.status(200).json({ success: true, value: { enabled: config?.enabled ?? true } });
  },
  PATCH: async ({ req, res, workspaceId, userId, access }) => {
    if (!access.isAdmin && !access.permissions.has("manage_features")) fail(403, "You don't have permission to change features");
    if (typeof req.body?.enabled !== "boolean") fail(400, "Choose on or off");
    await setConfig("guides", { enabled: req.body.enabled }, workspaceId);
    await audit(workspaceId, userId, "settings.update", "guides", { enabled: req.body.enabled });
    return res.status(200).json({ success: true });
  },
});
