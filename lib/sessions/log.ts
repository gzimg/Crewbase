import prisma from "@/utils/database";

/**
 * Session history. Crewbase writes these entries on the server when something
 * happens, so the history can be trusted. (Firefli let the browser write them.)
 */
export type SessionLogAction =
  | "session_created"
  | "session_ended"
  | "host_assigned"
  | "host_unassigned"
  | "role_assigned"
  | "role_unassigned"
  | "tag_assigned"
  | "tag_removed"
  | "note_added"
  | "note_deleted";

/** Actions the server records by itself. Older browsers may still send these; we ignore them. */
export const SERVER_LOGGED: readonly string[] = [
  "session_created",
  "session_ended",
  "host_assigned",
  "host_unassigned",
  "role_assigned",
  "role_unassigned",
  "tag_assigned",
  "tag_removed",
  "note_added",
  "note_deleted",
];

export async function logSession(
  sessionId: string,
  actorId: bigint,
  action: SessionLogAction | string,
  opts: { targetId?: bigint | null; metadata?: Record<string, unknown> } = {}
) {
  try {
    await prisma.sessionLog.create({
      data: {
        sessionId,
        actorId,
        targetId: opts.targetId ?? null,
        action,
        metadata: (opts.metadata || {}) as any,
      },
    });
  } catch (e) {
    // History should never stop the action itself from working
    console.error("[sessions] couldn't write history", action, e);
  }
}

export async function audit(workspaceId: number, userId: bigint, action: string, entity: string, details: Record<string, unknown>) {
  try {
    const { logAudit } = await import("@/utils/logs");
    await logAudit(workspaceId, Number(userId), action, entity, details as any);
  } catch {
    // Audit log is best-effort
  }
}
