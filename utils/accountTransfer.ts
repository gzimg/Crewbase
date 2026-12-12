import crypto from "crypto";
import prisma from "@/utils/database";

/**
 * Moving a Crewbase account to a different Roblox account.
 *
 * Everything that belongs to the old Roblox account (workspaces, roles, activity,
 * sessions, docs, HR and Team records, Discord link, Staff Passport, badges, site
 * roles, login details) is re-pointed to the new Roblox account in one database
 * transaction, so it either all moves or nothing does.
 *
 * People prove they own the new account by putting a short phrase in its Roblox
 * profile “About” section. Site staff can also move an account for someone who
 * has lost access to their old one.
 */

const CHALLENGES = "account_transfer_challenges";
const HISTORY = "account_transfers";
export const COOLDOWN_DAYS = 30;

// Rows the new account may already have from simply being in a group or logging in once.
// These are replaced by the old account’s data. Anything else means the new account is
// already in real use, and we stop rather than mix two people’s records.
const DISCARDABLE = new Set(["Notification", "rank", "workspaceMember", "_roleTouser", "RoleMember", "userInfo"]);

// User IDs stored without a database link. In-game targets (like a player ban on the old
// Roblox account) are deliberately left alone: those are about the Roblox account itself.
const LOOSE_COLUMNS: [string, string][] = [
  ["workspace", "ownerId"],
  ["DepartmentMember", "userId"],
  ["AuditLog", "userId"],
  ["inactivityNotice", "reviewedByUserId"],
  ["inactivityNotice", "revokedByUserId"],
  ["userBook", "redactedBy"],
  ["RemoteCommand", "issuedById"],
  ["PlayerBan", "bannedById"],
  ["PlayerBan", "unbannedById"],
  ["PlayerReport", "reviewedById"],
  ["AdminMessageLog", "sentById"],
  ["Recommendation", "targetUserId"],
  ["Recommendation", "createdById"],
  ["Recommendation", "editedById"],
  ["Recommendation", "statusChangedById"],
  ["RecommendationVote", "userId"],
  ["RecommendationComment", "authorId"],
  ["ApplicationForm", "createdById"],
  ["ApplicationSubmission", "userId"],
  ["ApplicationSubmission", "reviewedById"],
];

export type Challenge = { toId: string; toName: string; toDisplay: string | null; toAvatar: string | null; phrase: string; expires: number; verifiedAt: number | null };
export type TransferRecord = { from: string; fromName: string | null; to: string; toName: string; at: string; by: string; byName: string | null; viaStaff: boolean; reason?: string };

async function readJson<T>(key: string, fallback: T): Promise<T> {
  const row = await prisma.instanceConfig.findUnique({ where: { key } });
  return ((row?.value as unknown) as T) ?? fallback;
}
async function writeJson(key: string, value: unknown) {
  await prisma.instanceConfig.upsert({ where: { key }, update: { value: value as any }, create: { key, value: value as any } });
}

const WORDS = ["maple", "orbit", "harbor", "comet", "lantern", "cedar", "river", "summit", "ember", "falcon", "meadow", "pixel", "nova", "quartz", "willow", "tidal"];
function makePhrase() {
  const pick = () => WORDS[crypto.randomInt(WORDS.length)];
  return `crewbase-${pick()}-${pick()}-${crypto.randomInt(1000, 9999)}`;
}

export async function robloxUser(idOrName: { id?: string; username?: string }) {
  try {
    let id = idOrName.id;
    if (!id && idOrName.username) {
      const r = await fetch("https://users.roblox.com/v1/usernames/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usernames: [idOrName.username.trim()], excludeBannedUsers: false }),
        signal: AbortSignal.timeout(4000),
      }).then((x) => x.json());
      id = r?.data?.[0]?.id ? String(r.data[0].id) : undefined;
    }
    if (!id) return null;
    const [u, thumb] = await Promise.all([
      fetch(`https://users.roblox.com/v1/users/${id}`, { signal: AbortSignal.timeout(4000) }).then((x) => (x.ok ? x.json() : null)),
      fetch(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${id}&size=150x150&format=Png`, { signal: AbortSignal.timeout(4000) })
        .then((x) => (x.ok ? x.json() : null))
        .catch(() => null),
    ]);
    if (!u) return null;
    return { id: String(u.id), name: String(u.name), displayName: u.displayName ? String(u.displayName) : null, description: String(u.description || ""), isBanned: !!u.isBanned, avatar: thumb?.data?.[0]?.imageUrl || null };
  } catch {
    return null;
  }
}

/** Database columns that point at a user, read from the database itself so nothing is missed. */
async function userForeignKeys(tx: any): Promise<{ table: string; column: string }[]> {
  const rows: { tbl: string; col: string }[] = await tx.$queryRawUnsafe(`
    SELECT c.conrelid::regclass::text AS tbl, a.attname AS col
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.contype = 'f' AND c.confrelid = '"user"'::regclass`);
  return rows.map((r) => ({ table: r.tbl, column: r.col }));
}

const q = (ident: string) => (ident.startsWith('"') ? ident : `"${ident.replace(/"/g, '""')}"`);
const bare = (t: string) => t.replace(/^"|"$/g, "");

/** What would move, and whether the new account is already in use. */
export async function previewTransfer(fromId: string, toId: string) {
  const from = BigInt(fromId);
  const to = BigInt(toId);
  const [workspaces, roles, sessions, docs] = await Promise.all([
    prisma.workspaceMember.count({ where: { userId: from } }),
    prisma.role.count({ where: { members: { some: { userid: from } } } }),
    prisma.activitySession.count({ where: { userId: from } }),
    prisma.document.count({ where: { ownerId: from } }).catch(() => 0),
  ]);
  const ownedWorkspaces = await prisma.workspace.findMany({ where: { ownerId: from }, select: { groupName: true } });

  const conflicts: string[] = [];
  const existing = await prisma.user.findUnique({ where: { userid: to }, select: { userid: true } });
  if (existing) {
    const fks = await userForeignKeys(prisma);
    for (const fk of fks) {
      if (DISCARDABLE.has(bare(fk.table))) continue;
      const r: { n: bigint }[] = await prisma.$queryRawUnsafe(`SELECT COUNT(*)::bigint AS n FROM ${q(fk.table)} WHERE ${q(fk.column)} = $1`, to);
      if (Number(r[0]?.n || 0) > 0) conflicts.push(bare(fk.table));
    }
  }
  return { workspaces, roles, activitySessions: sessions, docs, ownedWorkspaces: ownedWorkspaces.map((w) => w.groupName || "a workspace"), conflicts: Array.from(new Set(conflicts)) };
}

/* ---------- Challenges (proving you own the new account) ---------- */

export async function startChallenge(fromId: string, to: { id: string; name: string; displayName: string | null; avatar: string | null }) {
  const all = await readJson<Record<string, Challenge>>(CHALLENGES, {});
  const now = Date.now();
  for (const [k, v] of Object.entries(all)) if (v.expires < now) delete all[k];
  const existing = all[fromId];
  const challenge: Challenge =
    existing && existing.toId === to.id
      ? { ...existing, expires: now + 60 * 60_000 }
      : { toId: to.id, toName: to.name, toDisplay: to.displayName, toAvatar: to.avatar, phrase: makePhrase(), expires: now + 60 * 60_000, verifiedAt: null };
  all[fromId] = challenge;
  await writeJson(CHALLENGES, all);
  return challenge;
}
export async function getChallenge(fromId: string): Promise<Challenge | null> {
  const all = await readJson<Record<string, Challenge>>(CHALLENGES, {});
  const c = all[fromId];
  return c && c.expires > Date.now() ? c : null;
}
export async function markVerified(fromId: string) {
  const all = await readJson<Record<string, Challenge>>(CHALLENGES, {});
  if (all[fromId]) {
    all[fromId].verifiedAt = Date.now();
    await writeJson(CHALLENGES, all);
  }
}
export async function cancelChallenge(fromId: string) {
  const all = await readJson<Record<string, Challenge>>(CHALLENGES, {});
  delete all[fromId];
  await writeJson(CHALLENGES, all);
}

/* ---------- History ---------- */

export async function getHistory(): Promise<TransferRecord[]> {
  return readJson<TransferRecord[]>(HISTORY, []);
}
export async function historyFor(userId: string) {
  return (await getHistory()).filter((h) => h.from === userId || h.to === userId);
}
export async function lastTransferAt(userId: string): Promise<number | null> {
  const mine = (await getHistory()).filter((h) => h.to === userId && !h.viaStaff);
  return mine.length ? Math.max(...mine.map((h) => new Date(h.at).getTime())) : null;
}

/* ---------- Doing the move ---------- */

function replaceId(text: string, from: string, to: string) {
  return text.replace(new RegExp(`(?<![0-9])${from}(?![0-9])`, "g"), to);
}

export async function performTransfer(opts: {
  fromId: string;
  to: { id: string; name: string; displayName: string | null; avatar: string | null };
  byId: string;
  byName: string | null;
  viaStaff: boolean;
  reason?: string;
}) {
  const from = BigInt(opts.fromId);
  const to = BigInt(opts.to.id);
  if (from === to) throw new Error("That’s the same Roblox account");
  const old = await prisma.user.findUnique({ where: { userid: from }, select: { username: true } });
  if (!old) throw new Error("Account not found");
  const preview = await previewTransfer(opts.fromId, opts.to.id);
  if (preview.conflicts.length) {
    throw new Error("That Roblox account already has its own Crewbase records, so it can’t take over this account. Ask Crewbase staff for help.");
  }

  await prisma.$transaction(
    async (tx) => {
      const fks = await userForeignKeys(tx);

      // 1. Clear out the new account’s throwaway rows (from logging in once or group syncs)
      const existing = await tx.user.findUnique({ where: { userid: to }, select: { userid: true } });
      if (existing) {
        for (const fk of fks) {
          if (DISCARDABLE.has(bare(fk.table))) await tx.$executeRawUnsafe(`DELETE FROM ${q(fk.table)} WHERE ${q(fk.column)} = $1`, to);
        }
        await tx.$executeRawUnsafe(`DELETE FROM "user" WHERE "userid" = $1`, to);
      }

      // 2. A copy of the account under the new Roblox ID, with the new name and picture
      await tx.$executeRawUnsafe(
        `INSERT INTO "user" SELECT (jsonb_populate_record(NULL::"user", to_jsonb(u) || jsonb_build_object('userid', $2::bigint, 'username', $3::text, 'displayName', $4::text, 'picture', $5::text))).* FROM "user" u WHERE u."userid" = $1`,
        from,
        to,
        opts.to.name,
        opts.to.displayName || opts.to.name,
        opts.to.avatar
      );

      // 3. Point everything at the new account
      for (const fk of fks) {
        await tx.$executeRawUnsafe(`UPDATE ${q(fk.table)} SET ${q(fk.column)} = $2 WHERE ${q(fk.column)} = $1`, from, to);
      }
      // Only columns that really exist: a failed statement would cancel the whole move
      const present: { t: string; c: string }[] = await tx.$queryRawUnsafe(
        `SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = current_schema()`
      );
      const has = new Set(present.map((p) => `${p.t}.${p.c}`));
      for (const [table, column] of LOOSE_COLUMNS) {
        if (!has.has(`${table}.${column}`)) continue;
        await tx.$executeRawUnsafe(`UPDATE ${q(table)} SET ${q(column)} = $2 WHERE ${q(column)} = $1`, from, to);
      }

      // 4. Remove the old account
      await tx.$executeRawUnsafe(`DELETE FROM "user" WHERE "userid" = $1`, from);

      // 5. IDs stored inside settings: Team, HR and Staffing items, departments, Discord links,
      //    Staff Passports, badges, site roles, reports and plan requests
      const configRows = await tx.config.findMany({ where: { OR: [{ key: { startsWith: "team:" } }, { key: "departments" }] }, select: { id: true, value: true } });
      for (const row of configRows) {
        const text = JSON.stringify(row.value);
        if (!text.includes(opts.fromId)) continue;
        const next = replaceId(text, opts.fromId, opts.to.id);
        if (next !== text) await tx.config.update({ where: { id: row.id }, data: { value: JSON.parse(next) } });
      }
      const siteRows = await tx.instanceConfig.findMany({ where: { key: { notIn: [HISTORY, CHALLENGES] } }, select: { key: true, value: true } });
      for (const row of siteRows) {
        const text = JSON.stringify(row.value);
        if (!text.includes(opts.fromId)) continue;
        const next = replaceId(text, opts.fromId, opts.to.id);
        if (next !== text) await tx.instanceConfig.update({ where: { key: row.key }, data: { value: JSON.parse(next) } });
      }
    },
    { timeout: 120_000, maxWait: 10_000 }
  );

  const record: TransferRecord = {
    from: opts.fromId,
    fromName: old.username,
    to: opts.to.id,
    toName: opts.to.name,
    at: new Date().toISOString(),
    by: opts.byId === opts.fromId ? opts.to.id : opts.byId,
    byName: opts.byName,
    viaStaff: opts.viaStaff,
    reason: opts.reason?.slice(0, 300),
  };
  await writeJson(HISTORY, [record, ...(await getHistory())].slice(0, 2000));
  await cancelChallenge(opts.fromId);

  // Let each workspace’s admins know, so nobody is confused by the new name
  try {
    const memberships = await prisma.workspaceMember.findMany({ where: { userId: to }, select: { workspaceGroupId: true } });
    const { notifyUsers } = await import("@/utils/teamNotify");
    for (const m of memberships) {
      const admins = await prisma.workspaceMember.findMany({ where: { workspaceGroupId: m.workspaceGroupId, isAdmin: true }, select: { userId: true } });
      await notifyUsers(
        m.workspaceGroupId,
        admins.map((a) => a.userId.toString()).filter((id) => id !== opts.to.id),
        "🔁 A staff member changed Roblox accounts",
        `${old.username || "Someone"} is now ${opts.to.name}. Their roles and records came with them. Check their group rank on Roblox matches.`,
        `/workspace/${m.workspaceGroupId}/profile/${opts.to.id}`
      );
    }
    if (memberships[0]) {
      await notifyUsers(memberships[0].workspaceGroupId, [opts.to.id], "✅ Your account moved", `Your Crewbase account is now on ${opts.to.name}. Log in with that Roblox account from now on.`, "/account").catch(() => {});
    }
  } catch (error) {
    console.error("[transfer] Couldn’t send notifications", error);
  }
  return record;
}
