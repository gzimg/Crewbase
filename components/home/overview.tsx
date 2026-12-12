import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import axios from "axios";
import { UsersThree, IdentificationBadge, Pulse, Timer, GameController, UserPlus, CalendarCheck, ListChecks } from "@phosphor-icons/react";

/** Community numbers and “your week”, shown at the top of the workspace home page. */
const cache = new Map<string, any>();
const fmt = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

export default function Overview() {
  const router = useRouter();
  const id = String(router.query.id || "");
  const [d, setD] = useState<any>(() => cache.get(id) || null);

  useEffect(() => {
    if (!id) return;
    if (cache.has(id)) setD(cache.get(id));
    axios.get(`/api/workspace/${id}/overview`).then((r) => { cache.set(id, r.data); setD(r.data); }).catch(() => {});
  }, [id]);

  const tiles = d
    ? [
        { Icon: UsersThree, label: "In your Roblox group", value: d.community.groupMembers?.toLocaleString() ?? "–" },
        { Icon: IdentificationBadge, label: "Staff on Crewbase", value: d.community.staff.toLocaleString(), sub: d.community.joinedThisWeek ? `+${d.community.joinedThisWeek} this week` : undefined },
        { Icon: Pulse, label: "Active this week", value: d.community.activeThisWeek.toLocaleString() },
        { Icon: Timer, label: "Hours in game, 7 days", value: d.community.hoursThisWeek.toLocaleString() },
        { Icon: GameController, label: "In game right now", value: d.community.inGameNow.toLocaleString(), live: d.community.inGameNow > 0 },
      ]
    : [];

  return (
    <section aria-label="Overview" className="mb-8 space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {(d ? tiles : Array.from({ length: 5 })).map((t: any, i: number) => (
          <div key={i} className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-700/70 dark:bg-zinc-800/80">
            {t ? (
              <>
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <t.Icon size={16} weight="duotone" className="text-primary" aria-hidden="true" />
                  {t.label}
                  {t.live && <span className="ml-auto h-2 w-2 animate-pulse rounded-full bg-emerald-500 motion-reduce:animate-none" aria-hidden="true" />}
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-zinc-900 dark:text-white">{t.value}</p>
                {t.sub && <p className="text-xs text-emerald-600 dark:text-emerald-400">{t.sub}</p>}
              </>
            ) : (
              <div className="animate-pulse space-y-3 motion-reduce:animate-none"><div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-700" /><div className="h-6 w-14 rounded bg-zinc-200 dark:bg-zinc-700" /></div>
            )}
          </div>
        ))}
      </div>
      {d && (
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            <Timer size={15} aria-hidden="true" /> You: <strong>{fmt(d.me.minutesThisWeek)}</strong> in game this week
          </span>
          <Link href={`/workspace/${id}/sessions`} className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            <CalendarCheck size={15} aria-hidden="true" />
            {d.me.nextShift ? <>Next shift: <strong>{d.me.nextShift.name}</strong>, {new Date(d.me.nextShift.date).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}</> : "No shifts booked"}
          </Link>
          <Link href={`/workspace/${id}/team/tasks`} className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            <ListChecks size={15} aria-hidden="true" /> {d.me.openTasks} open task{d.me.openTasks === 1 ? "" : "s"}
          </Link>
          {d.community.joinedThisWeek > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
              <UserPlus size={15} aria-hidden="true" /> {d.community.joinedThisWeek} new on the team
            </span>
          )}
        </div>
      )}
    </section>
  );
}
