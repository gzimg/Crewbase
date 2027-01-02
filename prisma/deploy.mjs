// Crewbase build step: apply database migrations, without blocking the deploy when
// the database simply can't be reached (for example Neon is asleep or over its
// monthly limit). A real migration error still stops the build.
import { spawnSync } from "node:child_process";

const UNREACHABLE = /P1001|P1002|P1017|Can't reach database server|exceeded the compute time quota|exceeded the data transfer quota|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|timeout expired/i;

function migrate(label, url, { required = true } = {}) {
  if (!url) return;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const r = spawnSync("npx", ["prisma", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
      encoding: "utf8",
      shell: process.platform === "win32",
    });
    const out = `${r.stdout || ""}${r.stderr || ""}`;
    process.stdout.write(out);
    if (r.status === 0) return console.log(`[Crewbase] The ${label} database is up to date.`);
    if (!UNREACHABLE.test(out) && !required) {
      console.warn(`\n[Crewbase] WARNING: setting up the ${label} database failed (see above). The site will still deploy; check BACKUP_DATABASE_URL.\n`);
      return;
    }
    if (!UNREACHABLE.test(out)) {
      console.error(`[Crewbase] Migrating the ${label} database failed. Stopping the build.`);
      process.exit(r.status || 1);
    }
    if (attempt === 1) {
      console.log(`[Crewbase] Couldn't reach the ${label} database. It may be waking up; trying once more in 10 seconds...`);
      spawnSync(process.execPath, ["-e", "setTimeout(()=>{},10000)"]);
    }
  }
  console.warn(
    `\n[Crewbase] WARNING: couldn't reach the ${label} database, so migrations were skipped.\n` +
      `The site will still deploy. Redeploy once the database is reachable again to apply any new migrations.\n`
  );
}

migrate(
  "main",
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL
);

// The backup database (BACKUP_DATABASE_URL) gets the same tables, so it's ready to copy into.
// Setting up tables needs a session connection. If BACKUP_DATABASE_URL is Supabase's
// transaction pooler (port 6543), use the session pooler (port 5432) for this one step.
const backupForMigrate = (() => {
  const raw = process.env.BACKUP_DATABASE_URL;
  if (!raw) return raw;
  try {
    const u = new URL(raw);
    if (u.port === "6543" && u.hostname.endsWith("pooler.supabase.com")) u.port = "5432";
    return u.toString();
  } catch {
    return raw;
  }
})();
migrate("backup", backupForMigrate, { required: false });
