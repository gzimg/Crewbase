import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import axios from "axios";

type Tile = { key: string; label: string; value: string; detail: string; tone: "good" | "warn" | "bad" | "neutral"; href: string };

const TONES: Record<Tile["tone"], string> = {
  good: "bg-emerald-500",
  warn: "bg-amber-500",
  bad: "bg-red-500",
  neutral: "bg-zinc-400",
};

/** Workspace health at a glance. Each tile shows only to people allowed to see it. New in Crewbase. */
const Health: React.FC = () => {
  const router = useRouter();
  const [tiles, setTiles] = useState<Tile[] | null>(null);

  useEffect(() => {
    if (!router.query.id) return;
    let alive = true;
    axios
      .get(`/api/workspace/${router.query.id}/home/health`)
      .then((r) => alive && setTiles(r.data.tiles))
      .catch(() => alive && setTiles([]));
    return () => {
      alive = false;
    };
  }, [router.query.id]);

  if (!tiles) return <p className="p-2 text-sm text-zinc-500">Checking…</p>;
  if (!tiles.length) return <p className="p-2 text-sm text-zinc-500 dark:text-zinc-400">Nothing to show for your role yet.</p>;

  return (
    <div className="grid h-full grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className="group rounded-lg border border-zinc-200 bg-white p-3 transition-colors hover:border-zinc-300 dark:border-zinc-700 dark:bg-zinc-800/60 dark:hover:border-zinc-600"
        >
          <div className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${TONES[t.tone]}`} aria-hidden="true" />
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{t.label}</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold text-zinc-900 dark:text-white">{t.value}</p>
          <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">{t.detail}</p>
        </Link>
      ))}
    </div>
  );
};

export default Health;
