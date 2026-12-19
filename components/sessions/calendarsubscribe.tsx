import { Fragment, useState } from "react";
import { Dialog, Transition } from "@headlessui/react";
import axios from "axios";
import toast from "react-hot-toast";
import { IconCalendarPlus, IconCopy, IconX } from "@tabler/icons-react";

/**
 * "Add to calendar": a private link to the sessions you host or work in,
 * for Google Calendar, Apple Calendar or Outlook. New in Crewbase.
 */
export default function CalendarSubscribe({ workspaceId }: { workspaceId: string | number }) {
  const [open, setOpen] = useState(false);
  const [links, setLinks] = useState<{ url: string; webcal: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async (reset = false) => {
    setBusy(true);
    try {
      const r = reset
        ? await axios.post(`/api/workspace/${workspaceId}/sessions/calendar-link`, { reset: true })
        : await axios.get(`/api/workspace/${workspaceId}/sessions/calendar-link`);
      setLinks({ url: r.data.url, webcal: r.data.webcal });
      if (reset) toast.success("New link made. The old one has stopped working.");
    } catch (e: any) {
      toast.error(e?.response?.data?.error || "Couldn't get your calendar link");
    } finally {
      setBusy(false);
    }
  };

  const openDialog = () => {
    setOpen(true);
    if (!links) load();
  };

  const copy = async () => {
    if (!links) return;
    try {
      await navigator.clipboard.writeText(links.url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it yourself.");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
      >
        <IconCalendarPlus className="h-4 w-4" aria-hidden="true" />
        Add to calendar
      </button>

      <Transition appear show={open} as={Fragment}>
        <Dialog as="div" className="relative z-50" onClose={() => setOpen(false)}>
          <div className="fixed inset-0 bg-black/40" aria-hidden="true" />
          <div className="fixed inset-0 flex items-center justify-center p-4">
            <Dialog.Panel className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
              <div className="flex items-start justify-between gap-4">
                <Dialog.Title className="text-lg font-semibold text-zinc-900 dark:text-white">Add your sessions to your calendar</Dialog.Title>
                <button onClick={() => setOpen(false)} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800" aria-label="Close">
                  <IconX className="h-5 w-5" />
                </button>
              </div>
              <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                Sessions you host or have a role in show up in your calendar automatically, with a reminder 15 minutes before. Changes can take a few hours to appear.
              </p>

              <div className="mt-5 flex gap-2">
                <input
                  readOnly
                  value={links?.url || (busy ? "Getting your link…" : "")}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  aria-label="Your calendar link"
                />
                <button onClick={copy} disabled={!links} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
                  <IconCopy className="h-4 w-4" aria-hidden="true" /> Copy
                </button>
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <a
                  href={links ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(links.webcal)}` : undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-zinc-200 px-3 py-2 text-center text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Add to Google Calendar
                </a>
                <a
                  href={links?.webcal}
                  className="rounded-lg border border-zinc-200 px-3 py-2 text-center text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Open in Apple Calendar or Outlook
                </a>
              </div>

              <div className="mt-6 border-t border-zinc-200 pt-4 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                Keep this link private: anyone with it can see your sessions.{" "}
                <button onClick={() => load(true)} disabled={busy} className="font-medium text-zinc-800 underline underline-offset-2 hover:text-zinc-950 disabled:opacity-50 dark:text-zinc-200">
                  Make a new link
                </button>{" "}
                if you shared it by mistake.
              </div>
            </Dialog.Panel>
          </div>
        </Dialog>
      </Transition>
    </>
  );
}
