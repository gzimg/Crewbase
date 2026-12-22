import { role, workspace, user, Session, SessionType, schedule, ActivitySession, document, wallPost, inactivityNotice, sessionUser, Quota, Ally, allyVisit, RoleMember } from "@prisma/client";
import prisma from "@/lib/db/failover";

// Crewbase: the client switches to the backup database (BACKUP_DATABASE_URL) when the
// main database is down. See lib/db/failover.ts.

export type { role, workspace, user, Session, SessionType, schedule, ActivitySession, document, wallPost, inactivityNotice, sessionUser, Quota, Ally, allyVisit, RoleMember };
export default prisma;
