import { useEffect, useState } from "react";
import axios from "axios";
import { IconFlame, IconAward } from "@tabler/icons-react";

type Data = {
  streak: number;
  bestStreak: number;
  weekMinutes: number;
  weekGoal: number;
  totalMinutes: number;
  milestones: number[];
  next: { hours: number; minutesToGo: number } | null;
};

const hrs = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ""}`.trim() : `${m}m`);

/** Weekly streak and total-hours milestones, on the profile's Activity tab. New in Crewbase. */
export default function Streak({ workspaceId, userId }: { workspaceId: string; userId: string }) {
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    let alive = true;
    axios
      .get(`/api/workspace/${workspaceId}/profile/${userId}/streak`)
      .then((r) => alive && setData(r.data))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [workspaceId, userId]);

  if (!data) return null;
  const weekDone = data.weekMinutes >= data.weekGoal;
  const progress = data.next ? Math.min(100, Math.round(((data.next.hours * 60 - data.next.minutesToGo) / (data.next.hours * 60)) * 100)) : 100;

  return (
    <div className="mb-6 grid gap-4 sm:grid-cols-2">
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-700 dark:bg-zinc-800">
        <div className="flex items-center gap-3">
          <span className={`flex h-11 w-11 items-center justify-center rounded-full ${data.streak ? "bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400" : "bg-zinc-100 text-zinc-400 dark:bg-zinc-700"}`}>
            <IconFlame className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-2xl font-semibold leading-none text-zinc-900 dark:text-white">
              {data.streak} week{data.streak === 1 ? "" : "s"}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Activity streak · best {data.bestStreak}</p>
          </div>
        </div>
        <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-300">
          {weekDone
            ? "This week counts. Keep it going next week."
            : `${hrs(data.weekGoal - data.weekMinutes)} more in game this week keeps the streak going.`}
        </p>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">A week counts with {data.weekGoal} minutes in game. Approved notices don&apos;t break it.</p>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-700 dark:bg-zinc-800">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-zinc-900 dark:text-white">Milestones</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{hrs(data.totalMinutes)} in game, all time</p>
        </div>
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Milestones reached">
          {data.milestones.length === 0 && <li className="text-xs text-zinc-500 dark:text-zinc-400">None yet. The first is at 10 hours.</li>}
          {data.milestones.map((h) => (
            <li key={h} className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              <IconAward className="h-3.5 w-3.5" aria-hidden="true" />
              {h}h
            </li>
          ))}
        </ul>
        {data.next && (
          <div className="mt-4">
            <div className="flex justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Next: {data.next.hours}h</span>
              <span>{hrs(data.next.minutesToGo)} to go</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-700" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Progress to ${data.next.hours} hours`}>
              <div className="h-full rounded-full bg-amber-500" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
