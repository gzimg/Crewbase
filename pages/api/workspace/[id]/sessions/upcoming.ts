import { sessionRoute } from "@/lib/sessions/route";
import { listSessions } from "@/lib/sessions/list";

/** Sessions you can see that haven't started more than an hour ago. GET → Session[] */
export default sessionRoute({
  GET: async ({ req, res, workspaceId, access }) => {
    res.status(200).json(await listSessions(req, workspaceId, access, true));
  },
});
