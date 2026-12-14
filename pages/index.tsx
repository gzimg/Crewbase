import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { fetchMe } from "@/lib/me";
import { preloadWorkspace, workspaceHome, workspaceIdFromPath } from "@/lib/workspacePreload";
import type { NextPage } from "next";
import Landing, { LandingMode } from "@/components/landing";

/**
 * The main page of the site. Everyone sees the Crewbase homepage here,
 * logged in or not. Logged-in users get a button that goes straight to
 * their workspace, which starts loading in the background right away.
 */
const Home: NextPage = () => {
  const router = useRouter();
  const [mode, setMode] = useState<LandingMode>("checking");
  const [user, setUser] = useState<{ displayname?: string; thumbnail?: string }>({});
  const [workspaceHref, setWorkspaceHref] = useState("/workspaces");

  useEffect(() => {
    fetchMe()
      .then((res) => {
        if (res.data?.user) {
          setUser(res.data.user);
          const href = workspaceHome(res.data.workspaces);
          setWorkspaceHref(href);
          setMode("loggedIn");
          preloadWorkspace(workspaceIdFromPath(href));
          router.prefetch(href).catch(() => {});
        } else {
          setMode("login");
        }
      })
      .catch((err) => {
        setMode(err.response?.data?.error === "Workspace not setup" ? "setup" : "login");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <Landing mode={mode} displayName={user.displayname} avatar={user.thumbnail} workspaceHref={workspaceHref} />;
};

export default Home;
