import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool, type PoolConfig } from "pg";

/**
 * Crewbase's database connection, with an optional backup database.
 *
 * Normally everything goes to the main database (Neon, DATABASE_URL). If
 * BACKUP_DATABASE_URL is set and the main database stops answering (asleep,
 * over its monthly limit, or down), Crewbase switches to the backup:
 *
 *   read-only  The site keeps working for viewing. Saving is paused, and the
 *              site switches back to the main database by itself once it answers.
 *   full       Saving works too, on the backup. Because the backup then has data
 *              the main database doesn't, the site stays on the backup until a site
 *              admin presses "Copy back and switch to main" (Site admin → Backup).
 *   off        Never switch.
 *
 * The mode and the switch state are kept in the backup database, so every
 * Vercel instance sees the same thing. Written for Crewbase.
 */

export type FailoverMode = "off" | "read-only" | "full";
export type FailoverState = {
  active: boolean; // the site is using the backup
  wrote: boolean; // something was saved to the backup while active (full mode)
  switching: boolean; // a copy back to the main database is running: saving paused
  since: string | null;
  reason: string | null;
};

export const MODE_KEY = "db_failover_mode";
export const STATE_KEY = "db_failover_state";
export const LAST_COPY_KEY = "db_backup_last_copy";
/** Kept in the backup only. The nightly copy keeps these instead of overwriting them. */
export const BACKUP_ONLY_KEYS = [MODE_KEY, STATE_KEY, LAST_COPY_KEY];

const EMPTY_STATE: FailoverState = { active: false, wrote: false, switching: false, since: null, reason: null };

export class DatabaseReadOnlyError extends Error {
  status = 503;
  constructor(message = "Crewbase is in read-only mode while its main database is down. You can look around, but saving is paused for now.") {
    super(message);
    this.name = "DatabaseReadOnlyError";
  }
}

/* ---------------- connections ---------------- */

/** pg's own SSL settings, without any sslmode in the URL overriding them. */
export function poolConfig(url: string, opts: { backup: boolean; max: number }): PoolConfig {
  if (!opts.backup) return { connectionString: url, max: opts.max, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 };
  const u = new URL(url);
  const noSsl = u.searchParams.get("sslmode") === "disable";
  for (const p of ["sslmode", "sslrootcert", "sslcert", "sslkey", "pgbouncer", "uselibpqcompat"]) u.searchParams.delete(p);
  const ca = process.env.BACKUP_DATABASE_CA?.replace(/\\n/g, "\n");
  return {
    connectionString: u.toString(),
    // Supabase signs its certificates with its own authority. With
    // BACKUP_DATABASE_CA set, the connection is fully verified; without it, it's
    // still encrypted.
    ssl: noSsl ? false : ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false },
    max: opts.max,
    // Supabase's pooler only allows a limited number of connections shared by every
    // running copy of the site, so backup connections are closed almost as soon as
    // they're done with.
    idleTimeoutMillis: 2000,
    connectionTimeoutMillis: 8000,
    allowExitOnIdle: true,
  };
}

const MAIN_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
const BACKUP_URL = process.env.BACKUP_DATABASE_URL || "";
export const backupConfigured = !!BACKUP_URL;

declare global {
  // eslint-disable-next-line no-var
  var __crewbaseDb: { main: PrismaClient; backupBase: PrismaClient | null; mainPool: Pool; backupPool: Pool | null } | undefined;
}

function makeClients() {
  const small = process.env.VERCEL ? 5 : 20;
  const mainPool = new Pool(poolConfig(MAIN_URL, { backup: false, max: parseInt(process.env.DB_POOL_MAX ?? String(small)) }));
  const main = new PrismaClient({ adapter: new PrismaPg(mainPool) });
  let backupPool: Pool | null = null;
  let backupBase: PrismaClient | null = null;
  if (BACKUP_URL) {
    // One connection per running copy of the site: there can be many copies at once
    backupPool = new Pool(poolConfig(BACKUP_URL, { backup: true, max: parseInt(process.env.BACKUP_POOL_MAX ?? (process.env.VERCEL ? "1" : "5")) }));
    backupBase = new PrismaClient({ adapter: new PrismaPg(backupPool) });
  }
  return { main, backupBase, mainPool, backupPool };
}

const clients = globalThis.__crewbaseDb || makeClients();
if (process.env.NODE_ENV !== "production") globalThis.__crewbaseDb = clients;

/** The backup database, without the read-only guard. For the copy job and the admin page. */
export const backupBase = clients.backupBase;

/* ---------------- shared mode and state (stored in the backup) ---------------- */

let modeCache: { value: FailoverMode; at: number } | null = null;
let stateCache: { value: FailoverState; at: number } | null = null;
// How long each running copy trusts what it last read from the backup. While the
// main database is healthy nothing here changes, so it's checked only every two
// minutes; a copy that finds the main database down switches straight away anyway.
const CACHE_MS = 120_000;

async function readKey<T>(key: string): Promise<T | null> {
  if (!backupBase) return null;
  const row = await backupBase.instanceConfig.findUnique({ where: { key } });
  return (row?.value as T) ?? null;
}

async function writeKey(key: string, value: unknown) {
  if (!backupBase) return;
  await backupBase.instanceConfig.upsert({ where: { key }, update: { value: value as any }, create: { key, value: value as any } });
}

export async function getMode(fresh = false): Promise<FailoverMode> {
  if (!backupBase) return "off";
  if (!fresh && modeCache && Date.now() - modeCache.at < CACHE_MS) return modeCache.value;
  try {
    const v = (await readKey<{ mode?: FailoverMode }>(MODE_KEY))?.mode;
    const mode: FailoverMode = v === "off" || v === "full" ? v : "read-only";
    modeCache = { value: mode, at: Date.now() };
    return mode;
  } catch {
    return modeCache?.value ?? "read-only";
  }
}

export async function setMode(mode: FailoverMode) {
  await writeKey(MODE_KEY, { mode });
  modeCache = { value: mode, at: Date.now() };
}

export async function getState(fresh = false): Promise<FailoverState> {
  if (!backupBase) return EMPTY_STATE;
  if (!fresh && stateCache && Date.now() - stateCache.at < CACHE_MS) return stateCache.value;
  try {
    const v = { ...EMPTY_STATE, ...((await readKey<FailoverState>(STATE_KEY)) || {}) };
    stateCache = { value: v, at: Date.now() };
    return v;
  } catch {
    return stateCache?.value ?? EMPTY_STATE;
  }
}

export async function setState(patch: Partial<FailoverState>) {
  const next = { ...(await getState(true)), ...patch };
  await writeKey(STATE_KEY, next);
  stateCache = { value: next, at: Date.now() };
  return next;
}

/* ---------------- noticing the main database is down ---------------- */

const UNREACHABLE =
  /P1001|P1002|P1008|P1017|P2024|Can't reach database server|exceeded the (compute time|data transfer) quota|endpoint (is disabled|has been disabled)|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|Connection terminated|connection timeout|timeout exceeded when trying to connect|Control plane request failed/i;
const QUOTA = /exceeded the (compute time|data transfer) quota|endpoint (is disabled|has been disabled)/i;

export function isUnreachable(e: any): boolean {
  if (!e) return false;
  const text = [e.code, e.name, e.message, e.cause?.message, e.cause?.code, JSON.stringify(e.meta ?? "")].join(" ");
  return UNREACHABLE.test(text);
}

let mainDownUntil = 0;
let lastFailure = 0;

async function markMainDown(e: any) {
  const quota = QUOTA.test(String(e?.message) + String(e?.cause?.message));
  mainDownUntil = Date.now() + (quota ? 10 * 60_000 : 60_000);
  if (!backupBase) return;
  try {
    const s = await getState();
    if (!s.active) {
      await setState({ active: true, since: new Date().toISOString(), reason: quota ? "The main database is over its monthly limit" : "The main database isn't answering" });
      console.warn("[db] Switched to the backup database:", e?.message);
    }
  } catch {}
}

/** The main database answered again. In read-only mode, go back to it. */
async function noteMainUp() {
  if (!backupBase) return;
  if (stateCache && !stateCache.value.active) return;
  try {
    const s = await getState(true);
    if (s.active && !s.wrote && !s.switching) await setState({ active: false, reason: null, since: null });
  } catch {}
}

/* ---------------- routing ---------------- */

const WRITES = new Set([
  "create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn",
  "upsert", "delete", "deleteMany", "$executeRaw", "$executeRawUnsafe",
]);
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

let wroteMarked = false;

/** The backup, with saving blocked unless the mode is "full". */
const backupGuarded: PrismaClient | null = backupBase
  ? (backupBase.$extends({
      query: {
        async $allOperations({ operation, args, query }) {
          if (WRITES.has(operation)) {
            const [mode, state] = await Promise.all([getMode(), getState()]);
            if (mode !== "full" || state.switching) throw new DatabaseReadOnlyError();
            if (!wroteMarked && !state.wrote) {
              await setState({ wrote: true });
              wroteMarked = true;
            }
          }
          return query(args);
        },
      },
    }) as unknown as PrismaClient)
  : null;

/** The main database. If it stops answering, the same request is retried on the backup when that's safe. */
const mainGuarded: PrismaClient = backupGuarded
  ? (clients.main.$extends({
      query: {
        async $allOperations({ model, operation, args, query }) {
          try {
            const result = await query(args);
            if (Date.now() - lastFailure < 5 * 60_000) noteMainUp();
            return result;
          } catch (e: any) {
            if (!isUnreachable(e)) throw e;
            lastFailure = Date.now();
            if ((await getMode()) === "off") throw e;
            await markMainDown(e);
            // Raw SQL can't be moved safely; the next request will go to the backup
            if (!model) throw e;
            return (backupGuarded as any)[lowerFirst(model)][operation](args);
          }
        },
      },
    }) as unknown as PrismaClient)
  : clients.main;

async function chooseClientState() {
  // Called in the background; keeps instances in step with each other
  if (!backupBase) return;
  try {
    await getState();
  } catch {}
}

let lastProbe = 0;
/** While the site is on the backup, quietly check once a minute whether the main database is back. */
function probeMain() {
  if (Date.now() - lastProbe < 60_000) return;
  lastProbe = Date.now();
  clients.main
    .$queryRawUnsafe("SELECT 1")
    .then(async () => {
      mainDownUntil = 0;
      await noteMainUp();
    })
    .catch((e) => {
      if (isUnreachable(e)) mainDownUntil = Math.max(mainDownUntil, Date.now() + 60_000);
    });
}

function active(): PrismaClient {
  if (!backupGuarded) return mainGuarded;
  const s = stateCache?.value;
  if (!stateCache || Date.now() - stateCache.at > CACHE_MS) void chooseClientState();
  // Once anything was saved to the backup (full mode), stay there until an admin copies it back
  if (s?.active && (s.wrote || s.switching)) return backupGuarded;
  // Another instance (or this one) found the main database down: use the backup and keep checking
  if (s?.active || Date.now() < mainDownUntil) {
    probeMain();
    return backupGuarded;
  }
  return mainGuarded;
}

/** Which database requests are going to right now, in this instance. */
export function usingBackup() {
  return active() === backupGuarded && !!backupGuarded;
}

/** The plain main database, for the copy job and health checks. */
export const mainBase = clients.main;

/** The client every part of Crewbase uses. Each use goes to whichever database is in charge. */
const prisma = new Proxy({} as PrismaClient, {
  get(_t, prop) {
    const client = active() as any;
    const value = client[prop];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

// Load the shared state once when an instance starts, so it doesn't send a
// request to a main database that another instance already found was down.
void chooseClientState();

export default prisma;
