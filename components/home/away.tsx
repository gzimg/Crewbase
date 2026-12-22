import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import axios from "axios";

type Person = { userId: string; username: string | null; picture: string | null; from: string; until: string | null };

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

/** Who's away now and this week, from approved inactivity notices. New in Crewbase. */
const Away: React.FC = () => {
  const router = useRouter();
  const [data, setData] = useState<{ now: Person[]; soon: Person[] } | null>(null);

  useEffect(() => {
    if (!router.query.id) return;
    let alive = true;
    axios
      .get(`/api/workspace/${router.query.id}/home/away`)
      .then((r) => alive && setData({ now: r.data.now, soon: r.data.soon }))
      .catch(() => alive && setData({ now: [], soon: [] }));
    return () => {
      alive = false;
    };
  }, [router.query.id]);

  if (!data) return <p className="p-2 text-sm text-zinc-500">Loading…</p>;
  if (!data.now.length && !data.soon.length)
    return <p className="p-2 text-sm text-zinc-500 dark:text-zinc-400">Nobody&apos;s away this week.</p>;

  const List = ({ title, people, soon }: { title: string; people: Person[]; soon?: boolean }) =>
    people.length ? (
      <div>
        <p className="mb-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">{title}</p>
        <ul className="space-y-1.5">
          {people.map((p) => (
            <li key={`${p.userId}-${p.from}`} className="flex items-center gap-2.5">
              {p.picture ? (
                <img src={p.picture} alt="" className="h-7 w-7 rounded-full bg-zinc-200 object-cover dark:bg-zinc-700" />
              ) : (
                <span className="h-7 w-7 rounded-full bg-zinc-200 dark:bg-zinc-700" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-900 dark:text-white">{p.username || p.userId}</span>
              <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                {soon ? `From ${day(p.from)}` : p.until ? `Back ${day(p.until)}` : "Until further notice"}
              </span>
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <div className="space-y-4">
      <List title={`Away now (${data.now.length})`} people={data.now} />
      <List title={`Starting this week (${data.soon.length})`} people={data.soon} soon />
    </div>
  );
};

export default Away;
