import { fail } from "@/lib/sessions/route";

/**
 * Discord webhook links. Crewbase only ever posts to discord.com webhooks, so a
 * saved link can't be pointed at some other server.
 */
const WEBHOOK = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/(\d{15,21})\/([A-Za-z0-9_-]{30,100})\/?$/;

export function cleanWebhook(value: unknown): string {
  if (typeof value !== "string" || !WEBHOOK.test(value.trim()))
    fail(400, "Paste a Discord webhook link. It looks like https://discord.com/api/webhooks/…");
  const [, id, token] = (value as string).trim().match(WEBHOOK)!;
  return `https://discord.com/api/webhooks/${id}/${token}`;
}

/** Shows only the start of a webhook link, so it can't be copied out of the page. */
export function maskWebhook(url: string | null | undefined): string {
  const m = (url || "").match(WEBHOOK);
  return m ? `https://discord.com/api/webhooks/${m[1]}/••••••••` : "";
}
