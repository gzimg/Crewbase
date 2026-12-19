import prisma from "@/utils/database";
import { getConfig } from "@/utils/configEngine";
import { sessionRoute, fail } from "@/lib/sessions/route";
import { requireAdmin } from "@/lib/workspace/admin";
import { cleanWebhook } from "@/lib/workspace/webhooks";

/**
 * Send a test birthday message. Rewritten for Crewbase.
 * POST { url? } → { success }   admins only. Without url, tests the saved link.
 */
export default sessionRoute(
  {
    POST: async ({ req, res, workspaceId, access }) => {
      requireAdmin(access);
      const given = req.body?.url;
      let url: string;
      if (!given || (typeof given === "string" && given.includes("••"))) {
        const saved = ((await getConfig("birthday_webhook", workspaceId)) || {}) as { url?: string };
        if (!saved.url) fail(400, "Add a Discord webhook link first");
        url = saved.url!;
      } else {
        url = cleanWebhook(given);
      }

      const workspace = await prisma.workspace.findUnique({
        where: { groupId: workspaceId },
        select: { groupName: true },
      });

      const embed = {
        title: "🎂 Birthday Notification Test",
        description: "This is a test of the birthday notification system!",
        color: 0xFF0099,
        fields: [
          {
            name: "Status",
            value: "✅ Webhook is configured correctly",
            inline: false,
          },
          {
            name: "Workspace",
            value: workspace?.groupName || "Unknown",
            inline: true,
          },
        ],
        footer: {
          text: "Crewbase Birthday Notifications",
        },
        timestamp: new Date().toISOString(),
      };

      const webhookBody = {
        embeds: [embed],
        username: "Crewbase Birthdays",
        avatar_url: `${process.env.NEXTAUTH_URL || ""}/crewbase.png`,
      };

      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(webhookBody),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) fail(400, response.status === 404 ? "Discord says that webhook doesn't exist any more" : `Discord turned the message down (status ${response.status})`);
      return res.status(200).json({ success: true });
    },
  },
  { rateLimit: { max: 5, windowMs: 60_000 } }
);
