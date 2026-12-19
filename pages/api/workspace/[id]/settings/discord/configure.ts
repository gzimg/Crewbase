import type { NextApiRequest, NextApiResponse } from 'next';
import { withPermissionCheck } from '@/utils/permissionsManager';
import prisma from '@/utils/database';
import DiscordAPI, { encryptToken } from '@/utils/discord';
import { logAudit } from '@/utils/logs';

type Data = {
  success: boolean;
  error?: string;
  integration?: Record<string, any>;
};

export default withPermissionCheck(handler, 'admin');

export async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  // Discord integration depends on the workspace's Crewbase plan
  {
    const { workspaceHasFeature, planUpgradeError } = await import('@/utils/plans');
    if (!(await workspaceHasFeature(String(req.query.id), 'discord'))) {
      return res.status(403).json(planUpgradeError('Discord integration') as any);
    }
  }

  const workspaceId = parseInt(req.query.id as string);
  if (!workspaceId) {
    return res.status(400).json({ success: false, error: 'Missing workspace id' });
  }

  const {
    botToken, guildId, channelId, enabledEvents, guildName, channelName,
    birthdayChannelId, birthdayChannelName, birthdayEnabled,
    embedTitle, embedColor, embedFooter, embedThumbnail,
    // User action embed templates
    promotionEmbedTitle, promotionEmbedColor, promotionEmbedDescription, promotionEmbedFooter,
    demotionEmbedTitle, demotionEmbedColor, demotionEmbedDescription, demotionEmbedFooter,
    warningEmbedTitle, warningEmbedColor, warningEmbedDescription, warningEmbedFooter,
    terminationEmbedTitle, terminationEmbedColor, terminationEmbedDescription, terminationEmbedFooter,
    resignationEmbedTitle, resignationEmbedColor, resignationEmbedDescription, resignationEmbedFooter,
    // Birthday embed templates
    birthdayEmbedTitle, birthdayEmbedColor, birthdayEmbedDescription,
    // Notice embed templates
    noticeSubmitEmbedTitle, noticeSubmitEmbedColor, noticeSubmitEmbedDescription, noticeSubmitEmbedFooter,
    noticeApprovalEmbedTitle, noticeApprovalEmbedColor, noticeApprovalEmbedDescription, noticeApprovalEmbedFooter,
    noticeDenialEmbedTitle, noticeDenialEmbedColor, noticeDenialEmbedDescription, noticeDenialEmbedFooter,
  } = req.body;

  let actualBotToken = botToken;
  let skipTestMessage = false;

  // Handle case where we're updating an existing integration
  if (botToken === "existing") {
    const existingIntegration = await prisma.discordIntegration.findUnique({
      where: { workspaceGroupId: workspaceId },
    });

    if (!existingIntegration) {
      return res.status(400).json({ success: false, error: 'No existing integration found' });
    }

    actualBotToken = existingIntegration.botToken; // This is already encrypted
    skipTestMessage = true; // Skip test message for updates
  } else {
    if (!botToken || typeof botToken !== 'string') {
      return res.status(400).json({ success: false, error: 'Bot token is required' });
    }
  }
  if (!guildId || typeof guildId !== 'string') {
    return res.status(400).json({ success: false, error: 'Guild ID is required' });
  }
  if (!channelId || typeof channelId !== 'string') {
    return res.status(400).json({ success: false, error: 'Channel ID is required' });
  }
  // guildName and channelName are optional for backward compatibility
  if (!Array.isArray(enabledEvents)) {
    return res.status(400).json({ success: false, error: 'Enabled events must be an array' });
  }

  // Crewbase: catch bad input now, instead of messages quietly failing to post later
  const snowflake = /^\d{15,21}$/;
  if (!snowflake.test(guildId)) return res.status(400).json({ success: false, error: "That server ID doesn't look right" });
  if (!snowflake.test(channelId)) return res.status(400).json({ success: false, error: "That channel ID doesn't look right" });
  if (birthdayChannelId && (typeof birthdayChannelId !== 'string' || !snowflake.test(birthdayChannelId)))
    return res.status(400).json({ success: false, error: "That birthday channel ID doesn't look right" });
  if (enabledEvents.length > 200 || enabledEvents.some((e: unknown) => typeof e !== 'string' || e.length > 80))
    return res.status(400).json({ success: false, error: 'One of the chosen events isn’t valid' });
  const limits: Array<[RegExp, number, string]> = [
    [/EmbedTitle$|^embedTitle$/, 256, 'titles'],
    [/EmbedDescription$/, 4000, 'messages'],
    [/EmbedFooter$|^embedFooter$/, 2048, 'footers'],
  ];
  for (const [field, value] of Object.entries(req.body || {})) {
    if (value === null || value === undefined || value === '') continue;
    if (/[Ee]mbedColor$/.test(field)) {
      if (typeof value !== 'string' || !/^#?[0-9a-f]{6}$/i.test(value))
        return res.status(400).json({ success: false, error: 'Colours must be hex codes like #3b82f6' });
      continue;
    }
    for (const [re, max, label] of limits) {
      if (re.test(field) && (typeof value !== 'string' || value.length > max))
        return res.status(400).json({ success: false, error: `Discord only allows ${max} characters in ${label}` });
    }
  }
  if (typeof guildName === 'string' && guildName.length > 100) return res.status(400).json({ success: false, error: 'Server name is too long' });
  if (typeof channelName === 'string' && channelName.length > 100) return res.status(400).json({ success: false, error: 'Channel name is too long' });

  try {
    let encryptedToken = actualBotToken;

    // Only test connection and encrypt if not using existing token
    if (!skipTestMessage) {
      const discord = new DiscordAPI(actualBotToken);

      // Test the connection by sending a test message
      const connectionTest = await discord.testConnection(channelId);
      if (!connectionTest) {
        return res.status(400).json({
          success: false,
          error: 'Failed to send test message to channel. Please check bot permissions.'
        });
      }

      // Encrypt the bot token before storing
      encryptedToken = encryptToken(actualBotToken);
    }

    // Upsert the Discord integration
    const integration = await prisma.discordIntegration.upsert({
      where: {
        workspaceGroupId: workspaceId,
      },
      update: {
        botToken: encryptedToken,
        guildId,
        guildName: guildName || null,
        channelId,
        channelName: channelName || null,
        birthdayChannelId: birthdayChannelId || null,
        birthdayChannelName: birthdayChannelName || null,
        birthdayEnabled: birthdayEnabled || false,
        embedTitle: embedTitle || null,
        embedColor: embedColor || null,
        embedFooter: embedFooter || null,
        embedThumbnail: embedThumbnail !== undefined ? embedThumbnail : true,
        // User action embed templates
        promotionEmbedTitle: promotionEmbedTitle || null,
        promotionEmbedColor: promotionEmbedColor || null,
        promotionEmbedDescription: promotionEmbedDescription || null,
        promotionEmbedFooter: promotionEmbedFooter || null,
        demotionEmbedTitle: demotionEmbedTitle || null,
        demotionEmbedColor: demotionEmbedColor || null,
        demotionEmbedDescription: demotionEmbedDescription || null,
        demotionEmbedFooter: demotionEmbedFooter || null,
        warningEmbedTitle: warningEmbedTitle || null,
        warningEmbedColor: warningEmbedColor || null,
        warningEmbedDescription: warningEmbedDescription || null,
        warningEmbedFooter: warningEmbedFooter || null,
        terminationEmbedTitle: terminationEmbedTitle || null,
        terminationEmbedColor: terminationEmbedColor || null,
        terminationEmbedDescription: terminationEmbedDescription || null,
        terminationEmbedFooter: terminationEmbedFooter || null,
        resignationEmbedTitle: resignationEmbedTitle || null,
        resignationEmbedColor: resignationEmbedColor || null,
        resignationEmbedDescription: resignationEmbedDescription || null,
        resignationEmbedFooter: resignationEmbedFooter || null,
        // Birthday embed templates
        birthdayEmbedTitle: birthdayEmbedTitle || null,
        birthdayEmbedColor: birthdayEmbedColor || null,
        birthdayEmbedDescription: birthdayEmbedDescription || null,
        // Notice embed templates
        noticeSubmitEmbedTitle: noticeSubmitEmbedTitle || null,
        noticeSubmitEmbedColor: noticeSubmitEmbedColor || null,
        noticeSubmitEmbedDescription: noticeSubmitEmbedDescription || null,
        noticeSubmitEmbedFooter: noticeSubmitEmbedFooter || null,
        noticeApprovalEmbedTitle: noticeApprovalEmbedTitle || null,
        noticeApprovalEmbedColor: noticeApprovalEmbedColor || null,
        noticeApprovalEmbedDescription: noticeApprovalEmbedDescription || null,
        noticeApprovalEmbedFooter: noticeApprovalEmbedFooter || null,
        noticeDenialEmbedTitle: noticeDenialEmbedTitle || null,
        noticeDenialEmbedColor: noticeDenialEmbedColor || null,
        noticeDenialEmbedDescription: noticeDenialEmbedDescription || null,
        noticeDenialEmbedFooter: noticeDenialEmbedFooter || null,
        enabledEvents,
        isActive: true,
        lastMessageAt: new Date(),
        errorCount: 0,
        lastError: null,
      },
      create: {
        workspaceGroupId: workspaceId,
        botToken: encryptedToken,
        guildId,
        guildName: guildName || null,
        channelId,
        channelName: channelName || null,
        birthdayChannelId: birthdayChannelId || null,
        birthdayChannelName: birthdayChannelName || null,
        birthdayEnabled: birthdayEnabled || false,
        embedTitle: embedTitle || null,
        embedColor: embedColor || null,
        embedFooter: embedFooter || null,
        embedThumbnail: embedThumbnail !== undefined ? embedThumbnail : true,
        // User action embed templates
        promotionEmbedTitle: promotionEmbedTitle || null,
        promotionEmbedColor: promotionEmbedColor || null,
        promotionEmbedDescription: promotionEmbedDescription || null,
        promotionEmbedFooter: promotionEmbedFooter || null,
        demotionEmbedTitle: demotionEmbedTitle || null,
        demotionEmbedColor: demotionEmbedColor || null,
        demotionEmbedDescription: demotionEmbedDescription || null,
        demotionEmbedFooter: demotionEmbedFooter || null,
        warningEmbedTitle: warningEmbedTitle || null,
        warningEmbedColor: warningEmbedColor || null,
        warningEmbedDescription: warningEmbedDescription || null,
        warningEmbedFooter: warningEmbedFooter || null,
        terminationEmbedTitle: terminationEmbedTitle || null,
        terminationEmbedColor: terminationEmbedColor || null,
        terminationEmbedDescription: terminationEmbedDescription || null,
        terminationEmbedFooter: terminationEmbedFooter || null,
        // Birthday embed templates
        birthdayEmbedTitle: birthdayEmbedTitle || null,
        birthdayEmbedColor: birthdayEmbedColor || null,
        birthdayEmbedDescription: birthdayEmbedDescription || null,
        // Notice embed templates
        noticeSubmitEmbedTitle: noticeSubmitEmbedTitle || null,
        noticeSubmitEmbedColor: noticeSubmitEmbedColor || null,
        noticeSubmitEmbedDescription: noticeSubmitEmbedDescription || null,
        noticeSubmitEmbedFooter: noticeSubmitEmbedFooter || null,
        noticeApprovalEmbedTitle: noticeApprovalEmbedTitle || null,
        noticeApprovalEmbedColor: noticeApprovalEmbedColor || null,
        noticeApprovalEmbedDescription: noticeApprovalEmbedDescription || null,
        noticeApprovalEmbedFooter: noticeApprovalEmbedFooter || null,
        noticeDenialEmbedTitle: noticeDenialEmbedTitle || null,
        noticeDenialEmbedColor: noticeDenialEmbedColor || null,
        noticeDenialEmbedDescription: noticeDenialEmbedDescription || null,
        noticeDenialEmbedFooter: noticeDenialEmbedFooter || null,
        enabledEvents,
        isActive: true,
        lastMessageAt: new Date(),
      },
    });

    // Log the configuration action
    await logAudit(workspaceId, null, 'discord.integration.configure', 'discord', {
      guildId,
      channelId,
      enabledEvents,
    });

    return res.status(200).json({
      success: true,
      integration: {
        id: integration.id,
        guildId: integration.guildId,
        guildName: integration.guildName || integration.guildId,
        channelId: integration.channelId,
        channelName: integration.channelName || integration.channelId,
        birthdayChannelId: integration.birthdayChannelId,
        birthdayChannelName: integration.birthdayChannelName || integration.birthdayChannelId,
        birthdayEnabled: integration.birthdayEnabled,
        embedTitle: integration.embedTitle,
        embedColor: integration.embedColor,
        embedFooter: integration.embedFooter,
        embedThumbnail: integration.embedThumbnail,
        promotionEmbedTitle: integration.promotionEmbedTitle,
        promotionEmbedColor: integration.promotionEmbedColor,
        promotionEmbedDescription: integration.promotionEmbedDescription,
        promotionEmbedFooter: integration.promotionEmbedFooter,
        demotionEmbedTitle: integration.demotionEmbedTitle,
        demotionEmbedColor: integration.demotionEmbedColor,
        demotionEmbedDescription: integration.demotionEmbedDescription,
        demotionEmbedFooter: integration.demotionEmbedFooter,
        warningEmbedTitle: integration.warningEmbedTitle,
        warningEmbedColor: integration.warningEmbedColor,
        warningEmbedDescription: integration.warningEmbedDescription,
        warningEmbedFooter: integration.warningEmbedFooter,
        terminationEmbedTitle: integration.terminationEmbedTitle,
        terminationEmbedColor: integration.terminationEmbedColor,
        terminationEmbedDescription: integration.terminationEmbedDescription,
        terminationEmbedFooter: integration.terminationEmbedFooter,
        resignationEmbedTitle: integration.resignationEmbedTitle,
        resignationEmbedColor: integration.resignationEmbedColor,
        resignationEmbedDescription: integration.resignationEmbedDescription,
        resignationEmbedFooter: integration.resignationEmbedFooter,
        birthdayEmbedTitle: integration.birthdayEmbedTitle,
        birthdayEmbedColor: integration.birthdayEmbedColor,
        birthdayEmbedDescription: integration.birthdayEmbedDescription,
        noticeSubmitEmbedTitle: integration.noticeSubmitEmbedTitle,
        noticeSubmitEmbedColor: integration.noticeSubmitEmbedColor,
        noticeSubmitEmbedDescription: integration.noticeSubmitEmbedDescription,
        noticeSubmitEmbedFooter: integration.noticeSubmitEmbedFooter,
        noticeApprovalEmbedTitle: integration.noticeApprovalEmbedTitle,
        noticeApprovalEmbedColor: integration.noticeApprovalEmbedColor,
        noticeApprovalEmbedDescription: integration.noticeApprovalEmbedDescription,
        noticeApprovalEmbedFooter: integration.noticeApprovalEmbedFooter,
        noticeDenialEmbedTitle: integration.noticeDenialEmbedTitle,
        noticeDenialEmbedColor: integration.noticeDenialEmbedColor,
        noticeDenialEmbedDescription: integration.noticeDenialEmbedDescription,
        noticeDenialEmbedFooter: integration.noticeDenialEmbedFooter,
        enabledEvents: integration.enabledEvents as string[],
        isActive: integration.isActive,
        lastMessageAt: integration.lastMessageAt?.toISOString() || null,
        errorCount: integration.errorCount,
        lastError: integration.lastError,
      },
    });
  } catch (error: any) {
    console.error('[Discord] Configure error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to configure Discord integration'
    });
  }
}
