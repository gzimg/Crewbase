import prisma from "@/utils/database";
import { sessionRoute, fail } from "@/lib/sessions/route";

/** Your own notices that are still waiting for review. GET → { success, notices } */
export default sessionRoute({
  GET: async ({ req, res, workspaceId, userId }) => {
    if (String(req.query.user) !== String(userId)) fail(403, "You can only see your own pending notices here");
    const notices = await prisma.inactivityNotice.findMany({
      where: { userId, workspaceGroupId: workspaceId, approved: false },
      orderBy: { startTime: "desc" },
    });
    return res.status(200).json({
      success: true,
      notices: notices.map((n) => ({ ...n, userId: n.userId.toString(), workspaceGroupId: Number(n.workspaceGroupId) })),
    });
  },
});
