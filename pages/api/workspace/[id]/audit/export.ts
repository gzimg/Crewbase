import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "@/utils/database";
import { withPermissionCheck } from "@/utils/permissionsManager";

/**
 * The audit log as a spreadsheet, with the same filters as the Audit Logs screen.
 * GET ?action=&search= → CSV of up to the newest 10,000 entries. New in Crewbase.
 */
const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ success: false, error: "Method not allowed" });
  const workspaceId = parseInt(req.query.id as string);
  const action = typeof req.query.action === "string" && req.query.action.length <= 100 ? req.query.action : "";
  const search = typeof req.query.search === "string" && req.query.search.length <= 100 ? req.query.search : "";

  const where: any = { workspaceGroupId: BigInt(workspaceId) };
  if (action) where.action = action;
  if (search) where.OR = [{ action: { contains: search, mode: "insensitive" } }, { entity: { contains: search, mode: "insensitive" } }];

  const rows = await prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 10_000 });
  const ids = Array.from(new Set(rows.map((r) => r.userId).filter((v): v is bigint => v !== null)));
  const users = ids.length ? await prisma.user.findMany({ where: { userid: { in: ids } }, select: { userid: true, username: true } }) : [];
  const names = new Map(users.map((u) => [String(u.userid), u.username]));

  const lines = [["Time (UTC)", "Who", "Roblox ID", "Action", "Target", "Details"]];
  for (const r of rows) {
    let details = "";
    try {
      details = r.details === null || r.details === undefined ? "" : JSON.stringify(r.details, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
    } catch {}
    if (details.length > 2000) details = details.slice(0, 2000) + "…";
    lines.push([
      r.createdAt.toISOString().replace("T", " ").slice(0, 19),
      r.userId !== null ? names.get(String(r.userId)) || "" : "System",
      r.userId !== null ? String(r.userId) : "",
      r.action,
      r.entity || "",
      details,
    ]);
  }
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`);
  return res.status(200).send("\uFEFF" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n"));
}

export default withPermissionCheck(handler, "view_audit_logs");
