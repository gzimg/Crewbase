import { useEffect, useState } from "react";
import axios from "axios";
import Link from "next/link";
import { IconAlertTriangle, IconDownload, IconChevronDown } from "@tabler/icons-react";

type Person = { userId: string; username: string | null; picture: string | null; roles: string[]; lastActive: string | null; daysQuiet: number | null };

const RANGES = [7, 14, 30];

/**
 * Needs attention: staff with no in-game activity for a while who aren't on a notice.
 * Shown to people with View activity. New in Crewbase.
 */
export default function NeedsAttention({ workspaceId }: { workspaceId: string }) {
  const [days, setDays] = useState(7);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let alive = true;
    setPeople(null);
    setError(null);
    axios
      .get(`/api/workspace/${workspaceId}/activity/needs-attention`, { params: { days } })
      .then((r) => alive && setPeople(r.data.people))
      .catch((e) => alive && setError(e?.response?.data?.error || "Couldn't load this list"));
    return () => {
      alive = false;
    };
  }, [workspaceId, days]);

  const shown = people ? (showAll ? people : people.slice(0, 8)) : [];

  return (
    <section className="mb-8 rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800" aria-labelledby="needs-attention-title">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4 dark:border-zinc-700">
        <div className="flex items-center gap-2">
          <IconAlertTriangle className="h-5 w-5 text-amber-500" aria-hidden="true" />
          <h2 id="needs-attention-title" className="text-base font-semibold text-zinc-900 dark:text-white">
            Needs attention
          </h2>
          {people && <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">{people.length}</span>}
        </div>
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Quiet for" className="flex rounded-lg border border-zinc-200 p-0.5 dark:border-zinc-700">
            {RANGES.map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                aria-pressed={days === d}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${days === d ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"}`}
              >
                {d} days
              </button>
            ))}
          </div>
          <a
            href={`/api/workspace/${workspaceId}/activity/needs-attention?days=${days}&format=csv`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <IconDownload className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </a>
        </div>
      </div>

      <div className="px-5 py-3">
        <p className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">
          {`Staff with no time in game for ${days} days who aren’t on a notice. People who joined recently are left out.`}
        </p>
        {error && <p className="py-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
        {!error && !people && <p className="py-3 text-sm text-zinc-500">Checking…</p>}
        {people && people.length === 0 && (
          <p className="py-3 text-sm text-zinc-600 dark:text-zinc-300">Everyone&apos;s been active in the last {days} days.</p>
        )}
        {people && people.length > 0 && (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-700/60">
            {shown.map((p) => (
              <li key={p.userId}>
                <Link href={`/workspace/${workspaceId}/profile/${p.userId}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-700/40">
                  {p.picture ? (
                    <img src={p.picture} alt="" className="h-8 w-8 rounded-full bg-zinc-200 object-cover dark:bg-zinc-700" />
                  ) : (
                    <span className="h-8 w-8 rounded-full bg-zinc-200 dark:bg-zinc-700" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-zinc-900 dark:text-white">{p.username || p.userId}</span>
                    <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">{p.roles.join(", ")}</span>
                  </span>
                  <span className={`shrink-0 text-xs font-medium ${p.lastActive ? "text-amber-700 dark:text-amber-400" : "text-red-600 dark:text-red-400"}`}>
                    {p.lastActive ? `Quiet for ${p.daysQuiet} day${p.daysQuiet === 1 ? "" : "s"}` : "Never active"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {people && people.length > 8 && (
          <button onClick={() => setShowAll((v) => !v)} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white">
            <IconChevronDown className={`h-3.5 w-3.5 transition-transform ${showAll ? "rotate-180" : ""}`} aria-hidden="true" />
            {showAll ? "Show fewer" : `Show all ${people.length}`}
          </button>
        )}
      </div>
    </section>
  );
}
