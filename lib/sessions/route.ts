import type { NextApiRequest, NextApiResponse } from "next";
import { withSessionRoute } from "@/lib/withSession";
import { validateCsrf } from "@/utils/csrf";
import { getWorkspaceLock, isUserSuspended } from "@/utils/siteSettings";
import { getSiteRole } from "@/utils/siteRoles";
import { getWorkspaceAccess, type WorkspaceAccess } from "./access";

/**
 * One wrapper for every Crewbase sessions API route.
 *
 * It does the checks every route needs, in one place, so no route can forget one:
 * signed in, not suspended, workspace not locked, CSRF on changes, a member of
 * this workspace, an allowed method, a rate limit, and clear error replies.
 */

export type SessionCtx = {
  req: NextApiRequest;
  res: NextApiResponse;
  workspaceId: number;
  userId: bigint;
  access: WorkspaceAccess;
};

type Handler = (ctx: SessionCtx) => Promise<unknown> | unknown;
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

type Options = {
  /** Requests allowed per person per window, for changes (not GETs). */
  rateLimit?: { max: number; windowMs: number; message?: string };
};

/** An error a handler can throw to send a specific status and message. */
export class SessionError extends Error {
  status: number;
  extra?: Record<string, unknown>;
  constructor(status: number, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const fail = (status: number, message: string, extra?: Record<string, unknown>): never => {
  throw new SessionError(status, message, extra);
};

const buckets = new Map<string, { count: number; reset: number }>();
function overLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now >= b.reset) {
    b = { count: 0, reset: now + windowMs };
    buckets.set(key, b);
    if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
  }
  b.count++;
  return b.count > max;
}

export function sessionRoute(handlers: Partial<Record<Method, Handler>>, options: Options = {}) {
  return withSessionRoute(async (req: NextApiRequest, res: NextApiResponse) => {
    const method = (req.method || "GET").toUpperCase() as Method;
    const handler = handlers[method];
    if (!handler) {
      res.setHeader("Allow", Object.keys(handlers).join(", "));
      return res.status(405).json({ success: false, error: "Method not allowed" });
    }

    const uid = (req as any).session?.userid;
    if (!uid) return res.status(401).json({ success: false, error: "Not logged in" });

    const workspaceId = Number.parseInt(String(req.query.id), 10);
    if (!Number.isFinite(workspaceId)) return res.status(400).json({ success: false, error: "Invalid workspace" });

    if (method !== "GET" && !validateCsrf(req, res)) {
      return res.status(403).json({ success: false, error: "CSRF validation failed. Invalid origin or referer." });
    }

    try {
      const [suspended, lock] = await Promise.all([isUserSuspended(uid), getWorkspaceLock(workspaceId)]);
      if (suspended) return res.status(403).json({ success: false, error: "account_suspended" });
      if (lock && !(await getSiteRole(uid))) return res.status(423).json({ success: false, error: "workspace_locked" });

      const access = await getWorkspaceAccess(uid, workspaceId);
      if (!access.isMember) return res.status(403).json({ success: false, error: "You're not a member of this workspace" });

      if (method !== "GET" && options.rateLimit) {
        const { max, windowMs, message } = options.rateLimit;
        const key = `${req.url?.split("?")[0]}:${method}:${uid}`;
        if (overLimit(key, max, windowMs)) {
          return res.status(429).json({ success: false, error: message || "Too many requests. Please wait a moment and try again." });
        }
      }

      return await handler({ req, res, workspaceId, userId: BigInt(uid), access });
    } catch (e: any) {
      if (res.headersSent) return;
      if (e instanceof SessionError) {
        return res.status(e.status).json({ success: false, error: e.message, ...(e.extra || {}) });
      }
      if (e?.name === "DatabaseReadOnlyError") {
        return res.status(503).json({ success: false, error: e.message, readOnly: true });
      }
      const code = e?.code as string | undefined;
      if (code === "P2025" || code === "P2003") return res.status(404).json({ success: false, error: "Not found. It may have been deleted." });
      if (code === "P2002") return res.status(409).json({ success: false, error: "That's already been done." });
      if (code === "P2023" || e?.name === "PrismaClientValidationError") return res.status(400).json({ success: false, error: "Invalid request." });
      console.error("[sessions] unhandled error", req.method, req.url, e);
      return res.status(500).json({ success: false, error: "Something went wrong. Please try again." });
    }
  });
}

/* ---------- small input helpers ---------- */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuidParam(value: unknown, name = "ID"): string {
  const v = Array.isArray(value) ? value[0] : value;
  if (typeof v !== "string" || !UUID.test(v)) fail(400, `Invalid ${name}`);
  return v as string;
}

export function userIdParam(value: unknown, name = "user"): bigint {
  const v = typeof value === "number" ? String(value) : value;
  if (typeof v !== "string" || !/^\d{1,20}$/.test(v)) fail(400, `Invalid ${name}`);
  return BigInt(v as string);
}

export function intParam(value: unknown, name: string, min: number, max: number): number {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max) fail(400, `Invalid ${name}`);
  return n as number;
}

export function textParam(value: unknown, name: string, maxLength: number, required = true): string {
  if (value === undefined || value === null || value === "") {
    if (required) fail(400, `${name} is required`);
    return "";
  }
  if (typeof value !== "string") fail(400, `Invalid ${name}`);
  const t = (value as string).trim();
  if (required && !t) fail(400, `${name} is required`);
  if (t.length > maxLength) fail(400, `${name} must be ${maxLength} characters or fewer`);
  return t;
}
