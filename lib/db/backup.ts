import { copyDatabase, mainDirectUrl, type CopyResult } from "@/lib/db/copy";
import { BACKUP_ONLY_KEYS, LAST_COPY_KEY, backupBase, backupConfigured, getState, setState } from "@/lib/db/failover";

/**
 * The two jobs a site admin (or the nightly schedule) can run on the backup
 * database. Written for Crewbase.
 */

export type LastCopy = { at: string; ok: boolean; tables?: number; rows?: number; ms?: number; error?: string; direction: "to-backup" | "to-main" };

export async function getLastCopy(): Promise<LastCopy | null> {
  if (!backupBase) return null;
  const row = await backupBase.instanceConfig.findUnique({ where: { key: LAST_COPY_KEY } }).catch(() => null);
  return (row?.value as LastCopy) ?? null;
}

async function recordCopy(entry: LastCopy) {
  if (!backupBase) return;
  await backupBase.instanceConfig
    .upsert({ where: { key: LAST_COPY_KEY }, update: { value: entry as any }, create: { key: LAST_COPY_KEY, value: entry as any } })
    .catch(() => {});
}

const friendly = (e: any) => {
  const m = String(e?.message || e);
  if (/exceeded the (compute time|data transfer) quota/i.test(m)) return "The main database is over its monthly limit, so it can't be read right now.";
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|Can't reach|timeout/i.test(m)) return `Couldn't connect: ${m}`;
  if (/password authentication failed/i.test(m)) return "The database password in the connection link is wrong.";
  if (/EMAXCONNSESSION|max clients reached/i.test(m))
    return "Supabase's session pooler is full (it allows only 15 connections). In Vercel, change BACKUP_DATABASE_URL to Supabase's transaction pooler link: the same link, but with port 6543 instead of 5432.";
  return m.slice(0, 300);
};

/** Main → backup. Skipped while the site is running on the backup, so nothing newer is overwritten. */
export async function backupNow(): Promise<CopyResult> {
  if (!backupConfigured) throw new Error("Add BACKUP_DATABASE_URL in Vercel first.");
  const state = await getState(true);
  if (state.active) throw new Error("The site is running on the backup right now, so it isn't copied over. Switch back to the main database first.");
  try {
    const r = await copyDatabase(
      { url: mainDirectUrl(), backup: false },
      { url: process.env.BACKUP_DATABASE_URL!, backup: true },
      { keepKeys: BACKUP_ONLY_KEYS }
    );
    await recordCopy({ at: new Date().toISOString(), ok: true, tables: r.tables, rows: r.rows, ms: r.ms, direction: "to-backup" });
    return r;
  } catch (e) {
    await recordCopy({ at: new Date().toISOString(), ok: false, error: friendly(e), direction: "to-backup" });
    throw new Error(friendly(e));
  }
}

/**
 * Go back to the main database after an outage. If anything was saved on the
 * backup, it's copied to the main database first, with saving paused meanwhile.
 */
export async function switchBackToMain(): Promise<{ copied: boolean; result?: CopyResult }> {
  if (!backupConfigured) throw new Error("No backup database is set up.");
  const state = await getState(true);
  if (!state.active) return { copied: false };
  if (!state.wrote) {
    await setState({ active: false, switching: false, since: null, reason: null });
    return { copied: false };
  }
  await setState({ switching: true });
  // Give other instances a moment to see that saving is paused
  await new Promise((r) => setTimeout(r, 35_000));
  try {
    const r = await copyDatabase(
      { url: process.env.BACKUP_DATABASE_URL!, backup: true },
      { url: mainDirectUrl(), backup: false },
      { dropKeys: BACKUP_ONLY_KEYS }
    );
    await setState({ active: false, wrote: false, switching: false, since: null, reason: null });
    await recordCopy({ at: new Date().toISOString(), ok: true, tables: r.tables, rows: r.rows, ms: r.ms, direction: "to-main" });
    return { copied: true, result: r };
  } catch (e) {
    await setState({ switching: false });
    await recordCopy({ at: new Date().toISOString(), ok: false, error: friendly(e), direction: "to-main" });
    throw new Error(friendly(e));
  }
}
