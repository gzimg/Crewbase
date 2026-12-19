import prisma from "@/utils/database";
import { sessionRoute } from "@/lib/sessions/route";
import { toJson } from "@/lib/sessions/queries";

/** When activity was last reset, and by whom. GET → { success, lastReset } */
export default sessionRoute({
  GET: async ({ res, workspaceId }) => {
    const lastReset = await prisma.activityReset.findFirst({
      where: { workspaceGroupId: workspaceId },
      orderBy: { resetAt: "desc" },
      include: { resetBy: { select: { username: true, picture: true } } },
    });
    return res.status(200).json({ success: true, lastReset: lastReset ? toJson(lastReset) : null });
  },
});
