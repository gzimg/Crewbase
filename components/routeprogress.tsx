import { useEffect, useRef, useState } from "react";
import Router from "next/router";

/**
 * A thin bar along the top of the window while a new page is loading, so a
 * click always shows that something is happening. It only appears if the
 * page takes longer than a moment, so fast page changes don't flicker.
 */
export default function RouteProgress() {
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const start = (url: string, { shallow }: { shallow: boolean }) => {
      if (shallow) return;
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (showTimer.current) clearTimeout(showTimer.current);
      showTimer.current = setTimeout(() => setState("loading"), 120);
    };
    const finish = () => {
      if (showTimer.current) clearTimeout(showTimer.current);
      setState((s) => (s === "loading" ? "done" : "idle"));
      hideTimer.current = setTimeout(() => setState("idle"), 300);
    };
    Router.events.on("routeChangeStart", start);
    Router.events.on("routeChangeComplete", finish);
    Router.events.on("routeChangeError", finish);
    return () => {
      Router.events.off("routeChangeStart", start);
      Router.events.off("routeChangeComplete", finish);
      Router.events.off("routeChangeError", finish);
      if (showTimer.current) clearTimeout(showTimer.current);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  if (state === "idle") return null;
  return (
    <div
      role="progressbar"
      aria-label="Loading page"
      className="pointer-events-none fixed inset-x-0 top-0 z-[9999] h-[2px]"
    >
      <div className={`h-full bg-primary ${state === "loading" ? "cb-progress-run" : "cb-progress-done"}`} />
    </div>
  );
}
