import { useEffect, useState } from "react";

/** "Continue with Discord" button, shown only when Discord login is set up on this site. */
export default function DiscordLoginButton({ label = "Continue with Discord" }: { label?: string }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    fetch("/api/auth/discord/config").then((r) => r.json()).then((d) => setEnabled(!!d.enabled)).catch(() => {});
  }, []);
  if (!enabled) return null;
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => (window.location.href = "/api/auth/discord/start?mode=login")}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5865F2] px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#4752c4]"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="currentColor">
          <path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.4C.6 9 .1 13.5.3 18a19.9 19.9 0 0 0 6 3l1.3-2.1a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12 0l.5.4a12.7 12.7 0 0 1-2 1l1.3 2.1a19.8 19.8 0 0 0 6-3c.5-5.2-.8-9.6-3.6-13.6ZM8.5 15.3c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Zm7 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.1 1.1 2.1 2.4-.9 2.4-2.1 2.4Z" />
        </svg>
        {label}
      </button>
      <p className="mt-1.5 text-center text-xs text-zinc-500">Works once your Discord is linked to your Crewbase account.</p>
    </div>
  );
}
