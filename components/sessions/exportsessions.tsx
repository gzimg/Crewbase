import { Fragment, useState } from "react";
import { Popover, Transition } from "@headlessui/react";
import { IconDownload } from "@tabler/icons-react";

// Local calendar date, so the default range matches the person's own day
const ymd = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

/** Download session history as a spreadsheet. New in Crewbase. */
export default function ExportSessions({ workspaceId }: { workspaceId: string }) {
  const today = new Date();
  const [from, setFrom] = useState(ymd(new Date(today.getTime() - 30 * 86400_000)));
  const [to, setTo] = useState(ymd(today));
  const valid = from && to && from <= to;

  return (
    <Popover className="relative">
      <Popover.Button className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700">
        <IconDownload className="h-4 w-4" aria-hidden="true" />
        Export
      </Popover.Button>
      <Transition as={Fragment} enter="transition duration-100 ease-out" enterFrom="opacity-0 translate-y-1" enterTo="opacity-100 translate-y-0">
        <Popover.Panel className="absolute right-0 z-30 mt-2 w-72 rounded-xl border border-zinc-200 bg-white p-4 shadow-xl dark:border-zinc-700 dark:bg-zinc-800">
          <p className="text-sm font-semibold text-zinc-900 dark:text-white">Download session history</p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">A spreadsheet of sessions, hosts and sign-ups. Up to a year at a time.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-xs text-zinc-600 dark:text-zinc-300">
              From
              <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-600 dark:bg-zinc-700 dark:text-white" />
            </label>
            <label className="text-xs text-zinc-600 dark:text-zinc-300">
              To
              <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-600 dark:bg-zinc-700 dark:text-white" />
            </label>
          </div>
          <a
            href={valid ? `/api/workspace/${workspaceId}/sessions/export?from=${from}&to=${to}` : undefined}
            aria-disabled={!valid}
            className={`mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white ${valid ? "hover:opacity-90" : "pointer-events-none opacity-50"}`}
          >
            <IconDownload className="h-4 w-4" aria-hidden="true" />
            Download CSV
          </a>
        </Popover.Panel>
      </Transition>
    </Popover>
  );
}
