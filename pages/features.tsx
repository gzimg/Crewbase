import { useEffect, useState } from "react";
import type { NextPage } from "next";
import { fetchMe } from "@/lib/me";
import { workspaceHome } from "@/lib/workspacePreload";
import Tour, { TourMode } from "@/components/tour";

/** The full tour of what Crewbase does. It used to be the homepage. */
const Features: NextPage = () => {
  const [mode, setMode] = useState<TourMode>("checking");
  const [user, setUser] = useState<{ displayname?: string; thumbnail?: string }>({});
  const [href, setHref] = useState("/workspaces");
  useEffect(() => {
    fetchMe()
      .then((res) => {
        if (res.data?.user) {
          setUser(res.data.user);
          setHref(workspaceHome(res.data.workspaces));
          setMode("loggedIn");
        } else setMode("login");
      })
      .catch((err) => setMode(err.response?.data?.error === "Workspace not setup" ? "setup" : "login"));
  }, []);
  return <Tour mode={mode} displayName={user.displayname} avatar={user.thumbnail} workspaceHref={href} />;
};

export default Features;
