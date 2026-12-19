import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";

/**
 * "I'm back early": shown when you're on an approved inactivity notice right now.
 * Ending it early means your activity counts again from today. New in Crewbase.
 */
export default function BackEarly({ workspaceId }: { workspaceId: string | number }) {
  const [notice, setNotice] = useState<{ id: string; endTime: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    axios
      .get(`/api/workspace/${workspaceId}/activity/notices/back`)
      .then((r) => alive && setNotice(r.data.notice || null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [workspaceId]);

  if (!notice) return null;

  const until = new Date(notice.endTime).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const endNow = async () => {
    if (!window.confirm("End your notice now? Your activity will count again from today.")) return;
    setBusy(true);
    try {
      await axios.post(`/api/workspace/${workspaceId}/activity/notices/back`, {});
      toast.success("Welcome back! Your notice has ended.");
      setNotice(null);
    } catch (e: any) {
      toast.error(e?.response?.data?.error || "Couldn't end your notice");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
      <p className="text-sm text-emerald-900 dark:text-emerald-200">
        You&apos;re on an inactivity notice until <strong>{until}</strong>.
      </p>
      <button
        onClick={endNow}
        disabled={busy}
        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        I&apos;m back early
      </button>
    </div>
  );
}
