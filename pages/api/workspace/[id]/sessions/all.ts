import { sessionRoute } from "@/lib/sessions/route";
import { listSessions } from "@/lib/sessions/list";

/** Every session in a date range that you're allowed to see. GET → Session[] */
export default sessionRoute({
  GET: async ({ req, res, workspaceId, access }) => {
    res.status(200).json(await listSessions(req, workspaceId, access, false));
  },
});
