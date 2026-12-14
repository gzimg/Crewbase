import axios from "axios";

/**
 * Workspace data shared between the workspace layout and the pages that lead
 * into it (the homepage, /workspaces, login). Starting the request early means
 * the workspace is usually ready by the time its page opens.
 */
export const workspaceCache = new Map<string, { at: number; data: any }>();
const inflight = new Map<string, Promise<any>>();

/** Fetch a workspace once; callers at the same time share the same request. */
export function loadWorkspace(id: string): Promise<any> {
  const running = inflight.get(id);
  if (running) return running;
  const p = axios
    .get("/api/workspace/" + id)
    .then((res) => {
      workspaceCache.set(id, { at: Date.now(), data: res.data.workspace });
      return res.data.workspace;
    })
    .finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}

/** Start loading a workspace in the background, ignoring errors. */
export function preloadWorkspace(id: string | number | null | undefined) {
  if (id === null || id === undefined || id === "") return;
  const key = String(id);
  const hit = workspaceCache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return;
  loadWorkspace(key).catch(() => {});
}

/**
 * Where "open my workspace" should go: the last workspace the person used if
 * they still belong to it, their only workspace, or the workspace list.
 */
export function workspaceHome(workspaces: { groupId: number | string }[] | undefined | null): string {
  const list = workspaces || [];
  let last: string | null = null;
  try {
    last = localStorage.getItem("lastWorkspace");
  } catch {}
  if (last && list.some((w) => String(w.groupId) === last)) return `/workspace/${last}`;
  if (list.length === 1) return `/workspace/${list[0].groupId}`;
  return "/workspaces?home=true";
}

/** The workspace ID inside a path from workspaceHome, if there is one. */
export function workspaceIdFromPath(path: string): string | null {
  const m = path.match(/^\/workspace\/(\d+)/);
  return m ? m[1] : null;
}
