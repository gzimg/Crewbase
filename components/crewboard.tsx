/**
 * The right-hand panel on the login page: a quiet, static picture of what a
 * Crewbase workspace looks like (a shift board), instead of decoration.
 * Names and numbers are examples, not real people.
 */
const crew = [
  { initials: "RK", name: "Riley_K", rank: "Head moderator", mins: 94, tone: "bg-amber-500/90" },
  { initials: "MO", name: "mira_ops", rank: "Supervisor", mins: 61, tone: "bg-sky-500/90" },
  { initials: "JT", name: "JayTrains", rank: "Trainer", mins: 38, tone: "bg-emerald-500/90" },
  { initials: "AV", name: "avery_v", rank: "Moderator", mins: 12, tone: "bg-rose-500/90" },
];

const week = [42, 65, 30, 78, 56, 88, 71];
const days = ["M", "T", "W", "T", "F", "S", "S"];

export default function CrewBoard() {
  return (
    <aside
      aria-hidden="true"
      className="relative hidden overflow-hidden bg-zinc-900 lg:flex lg:flex-col lg:justify-center lg:px-14 xl:px-20"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgb(255 255 255 / 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.04) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
        }}
      />
      <div className="relative max-w-[520px]">
        <p className="text-[34px] font-semibold leading-[1.1] tracking-[-0.025em] text-white">
          Shifts, ranks and reports for your Roblox staff team.
        </p>
        <p className="mt-4 max-w-[420px] text-[15px] leading-relaxed text-zinc-400">
          Crewbase tracks activity from your game, runs your sessions and keeps HR records, so your team spends less time on spreadsheets.
        </p>

        <div className="mt-10 rounded-xl border border-white/[0.08] bg-zinc-950/70 shadow-xl">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
            <span className="text-sm font-semibold text-white">On shift now</span>
            <span className="flex items-center gap-1.5 text-xs text-zinc-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              4 in game
            </span>
          </div>
          <ul className="divide-y divide-white/[0.05]">
            {crew.map((c) => (
              <li key={c.name} className="flex items-center gap-3 px-5 py-3">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold text-white ${c.tone}`}>
                  {c.initials}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-zinc-100">{c.name}</span>
                  <span className="block text-xs text-zinc-500">{c.rank}</span>
                </span>
                <span className="text-sm tabular-nums text-zinc-300">{c.mins} min</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-white/[0.06] px-5 py-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-zinc-400">Team minutes this week</span>
              <span className="text-sm font-semibold tabular-nums text-white">2,184</span>
            </div>
            <div className="mt-3 flex h-14 items-end gap-2">
              {week.map((h, i) => (
                <div key={i} className="flex h-full flex-1 flex-col justify-end">
                  <div
                    className={`w-full rounded-[3px] ${i === 5 ? "bg-[#D66C18]" : "bg-zinc-700"}`}
                    style={{ height: `${h}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex gap-2">
              {days.map((d, i) => (
                <span key={i} className="flex-1 text-center text-[10px] text-zinc-500">{d}</span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
