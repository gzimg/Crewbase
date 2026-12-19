import prisma from "@/utils/database";
import { saveEvidenceFile, parseBase64File } from "@/utils/evidenceManager";
import { sessionRoute, fail, uuidParam } from "@/lib/sessions/route";
import type { WorkspaceAccess } from "@/lib/sessions/access";
import { LIMITS, linkError, safeEvidenceUrl, textError } from "@/lib/moderation/validate";

/**
 * Case evidence. Rewritten for Crewbase.
 * GET  → { success, data: evidence[] }          needs View moderation
 * POST { fileName, fileData | (isExternalLink, fileUrl), description } → 201 { success, data }
 *                                               needs Upload evidence
 * Firefli listed evidence for any case ID, even from another workspace, let view-only
 * staff upload, and saved any link (including javascript: links) as evidence.
 */
export const config = { api: { bodyParser: { sizeLimit: "25mb" } } };

const has = (a: WorkspaceAccess, p: string) => a.isAdmin || a.permissions.has(p);

async function caseIn(workspaceId: number, caseId: string) {
  const found = await prisma.moderationCase.findFirst({
    where: { id: caseId, workspaceGroupId: BigInt(workspaceId) },
    select: { id: true, targetUserId: true, targetUsername: true },
  });
  if (!found) fail(404, "Case not found");
  return found!;
}

export default sessionRoute(
  {
    GET: async ({ req, res, workspaceId, access }) => {
      if (!has(access, "view_moderation")) fail(403, "You can't view moderation cases");
      const c = await caseIn(workspaceId, uuidParam(req.query.caseId, "case"));
      const evidence = await prisma.moderationEvidence.findMany({
        where: { caseId: c.id },
        include: { uploader: { select: { userid: true, username: true, picture: true } } },
        orderBy: { createdAt: "asc" },
      });
      const data = evidence.map((e) => ({ ...e, fileUrl: safeEvidenceUrl(e.fileUrl) }));
      return res.status(200).json({ success: true, data: JSON.parse(JSON.stringify(data, (_k, v) => (typeof v === "bigint" ? v.toString() : v))) });
    },

    POST: async ({ req, res, workspaceId, userId, access }) => {
      if (!has(access, "upload_evidence")) fail(403, "You can't add evidence");
      const c = await caseIn(workspaceId, uuidParam(req.query.caseId, "case"));
      const { fileName, fileData, description, isExternalLink, fileUrl } = req.body || {};

      const nameErr = typeof fileName !== "string" || !fileName.trim() ? "Give the evidence a name" : textError(fileName, "The name", LIMITS.fileName);
      if (nameErr) fail(400, nameErr);
      const descErr = textError(description, "The description", LIMITS.evidenceDescription);
      if (descErr) fail(400, descErr);

      let evidenceData;
      if (isExternalLink) {
        const err = linkError(fileUrl);
        if (err) fail(400, err);
        evidenceData = { caseId: c.id, uploadedBy: userId, fileUrl, fileName: fileName.trim(), fileType: "external_link", fileSize: 0, description: description || null };
      } else {
        if (typeof fileData !== "string" || !fileData) fail(400, "Choose a file to upload");
        const fileBuffer = parseBase64File(fileData);

        // Evidence storage limits depend on the workspace's Crewbase plan
        const { getPlanDefinition, getWorkspaceUsage } = await import("@/utils/plans");
        const { def } = await getPlanDefinition(String(workspaceId));
        if (fileBuffer.length > def.limits.evidenceFileMb * 1024 * 1024)
          fail(400, `Files can be up to ${def.limits.evidenceFileMb} MB on the ${def.name} plan.`);
        const usage = await getWorkspaceUsage(String(workspaceId));
        if (usage.evidenceFiles >= def.limits.evidenceFiles)
          fail(400, `This workspace has reached its ${def.name} plan limit of ${def.limits.evidenceFiles} evidence files. Delete old evidence or request a higher plan.`);

        let saved;
        try {
          saved = await saveEvidenceFile(c.id, fileName, fileBuffer);
        } catch (e: any) {
          fail(400, e?.message || "That file couldn't be saved");
        }
        evidenceData = { caseId: c.id, uploadedBy: userId, fileUrl: saved!.fileUrl, fileName: saved!.fileName, fileType: saved!.fileType, fileSize: saved!.fileSize, description: description || null };
      }

      const evidence = await prisma.moderationEvidence.create({
        data: evidenceData,
        include: { uploader: { select: { userid: true, username: true, picture: true } } },
      });
      await prisma.moderationLog.create({
        data: {
          workspaceGroupId: BigInt(workspaceId),
          actionBy: userId,
          action: "evidence_added",
          targetUser: c.targetUserId,
          targetUsername: c.targetUsername,
          caseId: c.id,
          details: { evidenceId: evidence.id, fileName: evidence.fileName, fileType: evidence.fileType },
        },
      });
      return res.status(201).json({ success: true, data: JSON.parse(JSON.stringify(evidence, (_k, v) => (typeof v === "bigint" ? v.toString() : v))) });
    },
  },
  { rateLimit: { max: 30, windowMs: 60_000 } }
);
