import prisma from "@/utils/database";
import { fetchOpenCloudGroupMembers } from "@/utils/openCloud";
import { sessionRoute, fail } from "@/lib/sessions/route";
import { requireAdmin } from "@/lib/workspace/admin";

/**
 * Check a Roblox Open Cloud key against this workspace's group. Rewritten for Crewbase.
 * POST { apiKey } → { valid, message, memberCount?, requiresUserSocialRead? }
 * Firefli let anyone signed in test any key against any group through Crewbase's
 * servers. Now it's admins only, and only against your own group.
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, access }) => {
      requireAdmin(access);
      const apiKey = typeof req.body?.apiKey === "string" ? req.body.apiKey.trim() : "";
      if (!apiKey || apiKey.length > 2000) fail(400, "Paste your Roblox API key");
      const workspace = await prisma.workspace.findUnique({ where: { groupId: workspaceId }, select: { groupId: true } });
      if (!workspace) fail(404, "Workspace not found");
      const groupId = Number(workspace!.groupId);

      try {
        const result = await fetchOpenCloudGroupMembers(groupId, apiKey, 1);
        let userApiValid = false;
        try {
          const userRes = await fetch("https://apis.roblox.com/cloud/v2/users/1", {
            headers: { "x-api-key": apiKey },
            signal: AbortSignal.timeout(10_000),
          });
          userApiValid = userRes.ok;
        } catch {}
        return res.status(200).json({
          valid: true,
          memberCount: result.members.length,
          message: userApiValid
            ? "Connected! This key works for your group."
            : "Group access works. Add user.social:read too if you want usernames and display names looked up.",
          requiresUserSocialRead: !userApiValid,
        });
      } catch (error: any) {
        const m = String(error?.message || "");
        let message = "This key doesn't work, or it's missing the permissions Crewbase needs.";
        if (m.includes("403")) message = "This key can't read your group's members. Add the Groups API with Read access for your group.";
        else if (m.includes("401") || m.includes("Invalid API Key")) message = "Roblox doesn't recognise this key. Check you copied all of it.";
        else if (m.includes("IP")) message = "This key only works from certain IP addresses. Set its allowed IPs to 0.0.0.0/0.";
        return res.status(200).json({ valid: false, message });
      }
    },
  },
  { rateLimit: { max: 10, windowMs: 60_000 } }
);
