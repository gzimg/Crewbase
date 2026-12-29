import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import axios from "axios";
import moment from "moment";
import { IconExternalLink, IconFileText } from "@tabler/icons-react";

/**
 * Home widget: the docs that changed most recently. Rewritten for Crewbase.
 * Shows only docs shared with you (or every doc, if you manage docs).
 */

type Row = { id: string; name: string; kind: "written" | "markdown" | "link"; preview: string; updatedAt: string };

const Docs: React.FC = () => {
  const router = useRouter();
  const ws = router.query.id as string;
  const [docs, setDocs] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ws) return;
    let live = true;
    axios
      .get(`/api/workspace/${ws}/home/docs`)
      .then((r) => live && setDocs(r.data.docs || []))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [ws]);

  if (failed) return <p className="p-2 text-sm text-zinc-500 dark:text-zinc-400">Docs couldn&apos;t be loaded.</p>;
  if (!docs) return <p className="p-2 text-sm text-zinc-500">Loading…</p>;
  if (!docs.length)
    return (
      <div className="p-2 text-sm text-zinc-500 dark:text-zinc-400">
        No docs yet.{" "}
        <Link href={`/workspace/${ws}/docs`} className="font-medium text-crew-700 hover:underline dark:text-crew-300">
          Open Docs
        </Link>
      </div>
    );

  return (
    <div className="flex h-full flex-col">
      <ul className="space-y-1">
        {docs.map((d) => (
          <li key={d.id}>
            <Link href={`/workspace/${ws}/docs/${d.id}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${d.kind === "link" ? "bg-sky-500/10 text-sky-600 dark:text-sky-300" : "bg-crew-500/10 text-crew-600 dark:text-crew-300"}`}>
                {d.kind === "link" ? <IconExternalLink className="h-[18px] w-[18px]" /> : <IconFileText className="h-[18px] w-[18px]" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-zinc-900 dark:text-white">{d.name}</span>
                <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">Updated {moment(d.updatedAt).fromNow()}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href={`/workspace/${ws}/docs`} className="mt-auto pt-3 text-sm font-medium text-crew-700 hover:underline dark:text-crew-300">
        See all docs
      </Link>
    </div>
  );
};

export default Docs;
