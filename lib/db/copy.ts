import { Client, type ClientConfig } from "pg";
import { poolConfig } from "@/lib/db/failover";

/**
 * Copies every Crewbase table from one database to another, replacing what's there.
 * Used for the nightly backup (main → backup) and for switching back after an
 * outage in "full" mode (backup → main). Written for Crewbase.
 *
 * - Everything happens in one transaction on the target: if anything fails, the
 *   target is left exactly as it was.
 * - Values are copied as Postgres text, so nothing is lost or rounded on the way
 *   (dates, big numbers, JSON, lists, files).
 * - Foreign keys are checked once at the end, so tables can be copied in any order.
 * - Each database keeps its own migration history. `keepKeys` rows of
 *   instanceConfig on the target are left as they were; `dropKeys` rows are removed.
 */

export type CopyResult = { tables: number; rows: number; ms: number; skipped: string[] };

const BATCH = 1000;
const MAX_PARAMS = 60000;
const SKIP_TABLES = new Set(["_prisma_migrations"]);

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;

// Return every value as the exact text Postgres sent, instead of turning it into a JS type
const rawTypes = { getTypeParser: () => (v: string) => v } as any;

function clientFor(url: string, backup: boolean): Client {
  const cfg = poolConfig(url, { backup, max: 1 }) as ClientConfig;
  return new Client({ ...cfg, types: rawTypes, statement_timeout: 0, query_timeout: 0 } as ClientConfig);
}

type Column = { name: string; generated: boolean };

async function tablesOf(c: Client): Promise<Map<string, Column[]>> {
  const r = await c.query(
    `SELECT c.relname AS table, a.attname AS column, (a.attgenerated <> '') AS generated
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
      WHERE n.nspname = 'public' AND c.relkind IN ('r','p')
      ORDER BY c.relname, a.attnum`
  );
  const map = new Map<string, Column[]>();
  for (const row of r.rows) {
    if (SKIP_TABLES.has(row.table)) continue;
    if (!map.has(row.table)) map.set(row.table, []);
    map.get(row.table)!.push({ name: row.column, generated: row.generated === "t" || row.generated === true });
  }
  return map;
}

export async function copyDatabase(
  from: { url: string; backup: boolean },
  to: { url: string; backup: boolean },
  opts: { keepKeys?: string[]; dropKeys?: string[]; onProgress?: (msg: string) => void } = {}
): Promise<CopyResult> {
  const started = Date.now();
  const src = clientFor(from.url, from.backup);
  const dst = clientFor(to.url, to.backup);
  await src.connect();
  await dst.connect();
  const restoreDeferrable: string[] = [];
  try {
    const [srcTables, dstTables] = await Promise.all([tablesOf(src), tablesOf(dst)]);
    const tables = Array.from(srcTables.keys()).filter((t) => dstTables.has(t));
    const skipped = Array.from(srcTables.keys()).filter((t) => !dstTables.has(t));
    if (!tables.length) throw new Error("The target database has no Crewbase tables yet. Redeploy so the build can set it up, then try again.");

    // A consistent snapshot of the source while we read it
    await src.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await src.query("SET TIME ZONE 'UTC'");

    await dst.query("BEGIN");
    await dst.query("SET TIME ZONE 'UTC'");

    // Let foreign keys be checked at the end instead of row by row
    const fks = await dst.query(
      `SELECT con.conname, rel.relname FROM pg_constraint con
         JOIN pg_class rel ON rel.oid = con.conrelid
         JOIN pg_namespace n ON n.oid = rel.relnamespace
        WHERE n.nspname = 'public' AND con.contype = 'f' AND NOT con.condeferrable`
    );
    for (const fk of fks.rows) {
      await dst.query(`ALTER TABLE ${q(fk.relname)} ALTER CONSTRAINT ${q(fk.conname)} DEFERRABLE INITIALLY IMMEDIATE`);
      restoreDeferrable.push(`ALTER TABLE ${q(fk.relname)} ALTER CONSTRAINT ${q(fk.conname)} NOT DEFERRABLE`);
    }
    await dst.query("SET CONSTRAINTS ALL DEFERRED");

    // Rows on the target that must survive the copy
    const keepKeys = opts.keepKeys || [];
    const dropKeys = opts.dropKeys || [];
    const kept = keepKeys.length && dstTables.has("instanceConfig")
      ? (await dst.query(`SELECT key, value::text AS value FROM "instanceConfig" WHERE key = ANY($1)`, [keepKeys])).rows
      : [];

    await dst.query(`TRUNCATE ${tables.map(q).join(", ")} RESTART IDENTITY`);

    let rows = 0;
    for (const table of tables) {
      const dstCols = new Set(dstTables.get(table)!.filter((c) => !c.generated).map((c) => c.name));
      const cols = srcTables.get(table)!.filter((c) => !c.generated && dstCols.has(c.name)).map((c) => c.name);
      if (!cols.length) continue;
      const colList = cols.map(q).join(", ");
      const perInsert = Math.max(1, Math.min(BATCH, Math.floor(MAX_PARAMS / cols.length)));

      await src.query(`DECLARE crewbase_copy NO SCROLL CURSOR FOR SELECT ${colList} FROM ${q(table)}`);
      for (;;) {
        const chunk = await src.query({ text: `FETCH ${perInsert} FROM crewbase_copy`, rowMode: "array" });
        if (!chunk.rows.length) break;
        const values: unknown[] = [];
        const tuples = chunk.rows.map((r: unknown[]) => {
          const start = values.length;
          values.push(...r);
          return `(${r.map((_, i) => `$${start + i + 1}`).join(",")})`;
        });
        await dst.query(`INSERT INTO ${q(table)} (${colList}) VALUES ${tuples.join(",")}`, values);
        rows += chunk.rows.length;
      }
      await src.query("CLOSE crewbase_copy");
      opts.onProgress?.(`${table} copied`);
    }

    // Make new rows get IDs after the copied ones
    const seqs = await dst.query(
      `SELECT c.relname AS table, a.attname AS column, pg_get_serial_sequence(quote_ident(c.relname), a.attname) AS seq
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
        WHERE n.nspname = 'public' AND c.relkind = 'r'
          AND pg_get_serial_sequence(quote_ident(c.relname), a.attname) IS NOT NULL`
    );
    for (const s of seqs.rows) {
      await dst.query(`SELECT setval($1, COALESCE((SELECT MAX(${q(s.column)}) FROM ${q(s.table)}), 0) + 1, false)`, [s.seq]);
    }

    if (kept.length || dropKeys.length) {
      await dst.query(`DELETE FROM "instanceConfig" WHERE key = ANY($1)`, [[...keepKeys, ...dropKeys]]);
      for (const k of kept) {
        await dst.query(`INSERT INTO "instanceConfig" (key, value, "updatedAt") VALUES ($1, $2::jsonb, now())`, [k.key, k.value]);
      }
    }

    await dst.query("COMMIT");
    await src.query("COMMIT");

    // Put the foreign keys back exactly as they were
    for (const sql of restoreDeferrable) await dst.query(sql).catch(() => {});

    return { tables: tables.length, rows, ms: Date.now() - started, skipped };
  } catch (e) {
    await dst.query("ROLLBACK").catch(() => {});
    await src.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    await src.end().catch(() => {});
    await dst.end().catch(() => {});
  }
}

/** The main database's direct (not pooled) address, best for long copies. */
export function mainDirectUrl() {
  return process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
}
