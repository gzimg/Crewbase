import Head from "next/head";
import Link from "next/link";
import { IconBrandDiscord, IconCheck, IconChevronDown, IconCircleDashed } from "@tabler/icons-react";

export type LandingMode = "checking" | "login" | "setup" | "loggedIn";
type LandingProps = { mode: LandingMode; displayName?: string; avatar?: string; workspaceHref?: string };

const SOURCE = process.env.NEXT_PUBLIC_SOURCE_URL || "https://github.com/TeamFirefli/firefli";
const DISCORD = process.env.NEXT_PUBLIC_DISCORD_INVITE || "";

/* Headlines use Bricolage Grotesque; everything else uses the site font (Onest). */
const DISPLAY: React.CSSProperties = { fontFamily: "'Bricolage Grotesque', 'Onest', ui-sans-serif, system-ui, sans-serif" };

/* ------------------------------------------------------------------ */
/* Content                                                            */
/* ------------------------------------------------------------------ */

const LADDER = [
  { rank: 255, name: "Founder" },
  { rank: 200, name: "Supervisor" },
  { rank: 150, name: "Senior moderator", next: true },
  { rank: 100, name: "Moderator", current: true },
  { rank: 50, name: "Trainee" },
  { rank: 1, name: "Member" },
];

const PATH_STEPS: { label: string; detail: string; done: boolean }[] = [
  { label: "Time in game this month", detail: "14h 20m of 12h", done: true },
  { label: "Moderator certification", detail: "Passed 2 Dec", done: true },
  { label: "No active warnings", detail: "Clean for 90 days", done: true },
  { label: "Reviews from supervisors", detail: "1 of 2", done: false },
];

const WEEK: { day: string; title: string; text: string }[] = [
  { day: "Mon", title: "Shifts go up", text: "A supervisor schedules the week's trainings. Staff claim slots and the bot posts them in Discord." },
  { day: "Tue", title: "Time counts itself", text: "Every minute staff spend in your game is logged against their quota. Nobody fills in a form." },
  { day: "Wed", title: "Someone needs a break", text: "A moderator files an inactivity notice for exams. Their quota pauses until they're back." },
  { day: "Thu", title: "A case gets written up", text: "A ban is logged with the clip and the reason, so the next shift knows what happened." },
  { day: "Fri", title: "Kudos and reviews", text: "Teammates thank each other in public. Supervisors leave a review where it counts." },
  { day: "Sat", title: "Peak hours", text: "Crewbase shows when most staff are online, so the big event lands at the right time." },
  { day: "Sun", title: "Promotion day", text: "Leaders see who has met their promotion path and rank them up from one screen." },
];

const INDEX: [string, string[]][] = [
  ["Track", ["Activity from your game", "Quotas", "Leaderboards", "Best times to host", "Burnout watch", "Insights"]],
  ["Run", ["Sessions and shifts", "Shift swaps", "Events", "Tasks", "Polls", "Docs and policies"]],
  ["Look after", ["HR cases and appeals", "Moderation records", "Inactivity notices", "Investigations", "Watchlist", "Audit log"]],
  ["Grow", ["Promotion paths", "Staff Passport", "Trainings and certifications", "Applications", "Kudos", "Staff of the Month"]],
];

const FAQ: [string, string][] = [
  ["What is Crewbase?", "A free website for running a Roblox group’s staff team. It brings activity tracking, sessions, moderation, promotions and team tools into one workspace."],
  ["How much does it cost?", "Nothing. Every plan is free. Larger groups can request Plus or Pro for higher limits, also free."],
  ["How does activity tracking work?", "A workspace admin adds our script to the group’s Roblox game. When staff play, their time is sent to Crewbase and counted towards their quota."],
  ["Do my staff need to install anything?", "No. Crewbase runs in the browser, and staff sign in with their Roblox account."],
  ["Can we use it in Discord?", "Yes. Add the Crewbase bot to your server and link it to your workspace for slash commands like /activity and /sessions."],
  ["Is Crewbase open source?", "Yes. It’s licensed under GPL-3.0 and based on Firefli, Orbit and Tovy. The source code is public."],
  ["Is it made by Roblox?", "No. Crewbase is an independent project and isn’t affiliated with Roblox Corporation or Discord."],
];

/* ------------------------------------------------------------------ */
/* Pieces                                                             */
/* ------------------------------------------------------------------ */

/** The hero picture: a Roblox group's rank ladder next to one staff member's promotion path. */
function RankLadder() {
  return (
    <div className="relative" aria-hidden="true">
      <div className="grid overflow-hidden rounded-2xl sm:grid-cols-[auto_1fr] border border-white/[0.08] bg-[#161a21]">
        {/* Ladder */}
        <ol className="hidden border-r border-white/[0.06] py-3 sm:block">
          {LADDER.map((r) => (
            <li
              key={r.rank}
              className={`flex items-center gap-3 py-2.5 pl-4 pr-5 text-sm ${
                r.current ? "bg-white/[0.04] text-white" : r.next ? "text-[#F0913F]" : "text-zinc-500"
              }`}
            >
              <span className="w-8 text-right tabular-nums text-xs text-zinc-500">{r.rank}</span>
              <span className={`relative flex h-2.5 w-2.5 items-center justify-center rounded-full ${r.current ? "bg-white" : r.next ? "border-2 border-[#F0913F]" : "bg-zinc-700"}`} />
              <span className="whitespace-nowrap">{r.name}</span>
            </li>
          ))}
        </ol>

        {/* Path */}
        <div className="flex min-w-0 flex-col p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-500/90 text-sm font-semibold text-white">MO</span>
            <div className="min-w-0">
              <p className="truncate font-semibold text-white">mira_ops</p>
              <p className="text-sm text-zinc-400">Moderator, working towards Senior moderator</p>
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-zinc-300">3 of 4 done</span>
              <span className="tabular-nums text-zinc-500">75%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full w-3/4 rounded-full bg-[#D66C18]" />
            </div>
          </div>

          <ul className="mt-5 space-y-1">
            {PATH_STEPS.map((s) => (
              <li key={s.label} className="flex items-start gap-3 rounded-lg px-2 py-2">
                {s.done ? (
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                    <IconCheck className="h-3.5 w-3.5" stroke={3} />
                  </span>
                ) : (
                  <IconCircleDashed className="mt-0.5 h-5 w-5 shrink-0 text-zinc-500" />
                )}
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm ${s.done ? "text-zinc-200" : "text-white"}`}>{s.label}</span>
                  <span className="block text-xs text-zinc-500">{s.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="sr-only">
        An example promotion path: a moderator has met three of four requirements to become a senior moderator.
      </p>
    </div>
  );
}

/** A Discord-style exchange showing the bot answering /activity. */
function BotExchange() {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#1e1f24] p-5 text-[15px]" aria-hidden="true">
      <div className="flex gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/90 text-xs font-semibold text-white">RK</span>
        <div>
          <p className="text-sm"><span className="font-semibold text-white">Riley_K</span> <span className="text-xs text-zinc-500">Today at 6:02 PM</span></p>
          <p className="mt-1 text-zinc-300">
            <span className="rounded bg-[#5865F2]/25 px-1 text-[#c9cdfb]">/activity</span> member: @mira_ops
          </p>
        </div>
      </div>
      <div className="mt-5 flex gap-3">
        <img src="/crewbase-mark-white.svg" alt="" className="h-9 w-9 shrink-0 rounded-full bg-[#D66C18] p-1.5" />
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            <span className="font-semibold text-white">Crewbase</span>{" "}
            <span className="rounded bg-[#5865F2] px-1 py-px text-[10px] font-semibold text-white">APP</span>{" "}
            <span className="text-xs text-zinc-500">Today at 6:02 PM</span>
          </p>
          <div className="mt-2 rounded border-l-4 border-[#D66C18] bg-black/20 px-4 py-3">
            <p className="font-semibold text-white">mira_ops this week</p>
            <dl className="mt-3 grid grid-cols-3 gap-4 text-sm">
              <div><dt className="text-zinc-400">In game</dt><dd className="mt-0.5 font-semibold tabular-nums text-white">14h 20m</dd></div>
              <div><dt className="text-zinc-400">Quota</dt><dd className="mt-0.5 font-semibold text-emerald-400">Met</dd></div>
              <div><dt className="text-zinc-400">Sessions</dt><dd className="mt-0.5 font-semibold tabular-nums text-white">3 hosted</dd></div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                               */
/* ------------------------------------------------------------------ */

export default function Landing({ mode, displayName, avatar, workspaceHref = "/workspaces" }: LandingProps) {
  const primary =
    mode === "loggedIn"
      ? { href: workspaceHref, label: "Open your workspace" }
      : mode === "setup"
      ? { href: "/welcome", label: "Set up Crewbase" }
      : mode === "checking"
      ? // Still checking who's here: /workspaces sends people to the right place either way
        { href: "/workspaces", label: "Get started free" }
      : { href: "/login", label: "Get started free" };

  const btnPrimary = "inline-flex items-center justify-center gap-2 rounded-lg bg-[#D66C18] px-5 py-3 font-semibold text-white hover:bg-[#e27a26]";
  const btnQuiet = "inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.12] px-5 py-3 font-semibold text-white hover:bg-white/[0.05]";

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#11141a] text-zinc-300 antialiased">
      <Head>
        <title>Crewbase - Staff management for Roblox groups</title>
        <meta name="description" content="Crewbase is a free, open-source staff management platform for Roblox groups: activity tracking, sessions, moderation, promotions and a Discord bot." />
        <link rel="canonical" href="https://crewbase.dev/" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Crewbase" />
        <meta property="og:url" content="https://crewbase.dev/" />
        <meta property="og:title" content="Crewbase - Staff management for Roblox groups" />
        <meta property="og:description" content="Free, open-source staff management for Roblox groups." />
        <meta property="og:image" content="https://crewbase.dev/screenshots/dashboard.jpg" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="theme-color" content="#11141a" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&display=swap" />
      </Head>

      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#11141a]/95 backdrop-blur">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="Crewbase home"><img src="/wlogo.svg" alt="Crewbase" className="h-7 w-auto" /></Link>
          <div className="flex items-center gap-1 text-sm">
            <a href="#week" className="hidden rounded-lg px-3 py-2 text-zinc-400 hover:text-white md:block">How it works</a>
            <a href="#features" className="hidden rounded-lg px-3 py-2 text-zinc-400 hover:text-white md:block">Features</a>
            <Link href="/plans" className="hidden rounded-lg px-3 py-2 text-zinc-400 hover:text-white md:block">Plans</Link>
            <Link href="/bot" className="hidden rounded-lg px-3 py-2 text-zinc-400 hover:text-white md:block">Discord bot</Link>
            <Link href="/help" className="hidden rounded-lg px-3 py-2 text-zinc-400 hover:text-white md:block">Help</Link>
            {mode === "loggedIn" ? (
              <Link href={workspaceHref} className="ml-2 flex items-center gap-2 rounded-lg bg-white/[0.06] px-3 py-1.5 font-medium text-white hover:bg-white/[0.1]">
                {avatar && <img src={avatar} alt="" aria-hidden="true" className="h-6 w-6 rounded-full bg-zinc-700" />}
                <span className="max-w-[140px] truncate">{displayName || "Your workspaces"}</span>
              </Link>
            ) : mode === "checking" ? (
              <span className="ml-2 h-9 w-28" aria-hidden="true" />
            ) : (
              <>
                <Link href="/login" className="rounded-lg px-3 py-2 font-medium text-white hover:bg-white/5">Log in</Link>
                <Link href={primary.href} className="ml-1 rounded-lg bg-[#D66C18] px-3 py-2 font-semibold text-white hover:bg-[#e27a26]">Sign up</Link>
              </>
            )}
          </div>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-24 pt-16 sm:pt-24 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          <div>
            <h1 style={DISPLAY} className="text-[44px] font-bold leading-[0.98] tracking-[-0.035em] text-white sm:text-[68px]">
              The staff office for your Roblox group
            </h1>
            <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-zinc-400">
              Crewbase counts your staff’s time in game, runs your shifts, keeps your HR records and shows everyone exactly what their next promotion takes.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href={primary.href} className={btnPrimary}>{primary.label}</Link>
              <Link href="/bot" className={btnQuiet}>
                <IconBrandDiscord className="h-5 w-5" aria-hidden="true" /> Add the Discord bot
              </Link>
            </div>
            {mode === "setup" && <p className="mt-4 text-sm text-zinc-500">The first person to finish setup becomes this site’s owner.</p>}
            <p className="mt-8 max-w-md text-sm leading-relaxed text-zinc-500">
              Free on every plan and open source. Staff just sign in with Roblox, nothing to install.
            </p>
          </div>
          <RankLadder />
        </section>

        {/* A week */}
        <section id="week" className="scroll-mt-20 border-t border-white/[0.06]">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr] lg:items-end">
              <h2 style={DISPLAY} className="text-4xl font-bold leading-[1.02] tracking-[-0.03em] text-white sm:text-5xl">
                A week on a staff team, with Crewbase
              </h2>
              <p className="max-w-xl text-zinc-400 lg:justify-self-end">
                From the first shift on Monday to promotions on Sunday, here’s the busywork Crewbase takes off your leadership team.
              </p>
            </div>

            <ol className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.07] sm:grid-cols-2 lg:grid-cols-7">
              {WEEK.map((d, i) => (
                <li key={d.day} className={`flex flex-col bg-[#11141a] p-5 ${i === 6 ? "lg:bg-[#1a1510]" : ""}`}>
                  <span className={`text-sm font-semibold ${i === 6 ? "text-[#F0913F]" : "text-zinc-500"}`}>{d.day}</span>
                  <h3 className="mt-6 font-semibold leading-snug text-white">{d.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">{d.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Signature features */}
        <section className="border-t border-white/[0.06] bg-[#0e1116]">
          <div className="mx-auto grid max-w-6xl gap-16 px-5 py-24 lg:grid-cols-2">
            <div>
              <h2 style={DISPLAY} className="text-3xl font-bold leading-[1.05] tracking-[-0.03em] text-white sm:text-4xl">
                No more “why did they get promoted and not me?”
              </h2>
              <p className="mt-5 leading-relaxed text-zinc-400">
                With <strong className="font-semibold text-zinc-200">promotion paths</strong>, you publish exactly what each rank takes: time in game,
                certifications, reviews and a clean record. Every staff member sees a live checklist, and leaders see who’s ready.
              </p>
              <p className="mt-4 leading-relaxed text-zinc-400">
                When someone moves on, their <strong className="font-semibold text-zinc-200">Staff Passport</strong> goes with them: one link showing their real
                roles, time on the team and recognition, straight from Crewbase. It’s off by default and always their choice.
              </p>
            </div>

            {/* Passport card */}
            <div className="self-center" aria-hidden="true">
              <div className="mx-auto max-w-md rounded-2xl border border-white/[0.08] bg-[#eef0f4] p-6 text-zinc-900 shadow-2xl sm:rotate-[1.5deg]">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-zinc-500">Staff Passport</p>
                  <img src="/crewbase-mark.svg" alt="" className="h-6 w-6" />
                </div>
                <div className="mt-5 flex items-center gap-4">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-sky-600 text-lg font-semibold text-white">MO</span>
                  <div>
                    <p style={DISPLAY} className="text-2xl font-bold tracking-[-0.02em]">mira_ops</p>
                    <p className="text-sm text-zinc-600">Verified by Crewbase</p>
                  </div>
                </div>
                <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-zinc-900/10 pt-5 text-sm">
                  <div><dt className="text-zinc-500">Highest rank</dt><dd className="font-semibold">Senior moderator</dd></div>
                  <div><dt className="text-zinc-500">On the team</dt><dd className="font-semibold">1 year, 4 months</dd></div>
                  <div><dt className="text-zinc-500">Time in game</dt><dd className="font-semibold tabular-nums">412 hours</dd></div>
                  <div><dt className="text-zinc-500">Certifications</dt><dd className="font-semibold">Moderator, Trainer</dd></div>
                  <div className="col-span-2"><dt className="text-zinc-500">Recognition</dt><dd className="font-semibold">Staff of the Month, March and August</dd></div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* Feature index */}
        <section id="features" className="scroll-mt-20 border-t border-white/[0.06]">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <h2 style={DISPLAY} className="max-w-2xl text-4xl font-bold leading-[1.02] tracking-[-0.03em] text-white sm:text-5xl">
              Everything else your team runs on
            </h2>
            <div className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
              {INDEX.map(([group, items]) => (
                <div key={group}>
                  <h3 className="border-b border-white/[0.08] pb-3 font-semibold text-white">{group}</h3>
                  <ul className="mt-4 space-y-2.5">
                    {items.map((it) => (
                      <li key={it} className="text-zinc-400">{it}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Discord */}
        <section className="border-t border-white/[0.06] bg-[#0e1116]">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 py-24 lg:grid-cols-[1fr_1.1fr]">
            <div>
              <h2 style={DISPLAY} className="text-3xl font-bold leading-[1.05] tracking-[-0.03em] text-white sm:text-4xl">
                Ask Discord, get an answer from Crewbase
              </h2>
              <p className="mt-5 leading-relaxed text-zinc-400">
                Add the bot to your server and staff can check their activity, the leaderboard and upcoming sessions without opening the site.
                It can also verify members and give them roles that match their group rank.
              </p>
              <Link href="/bot" className={`${btnQuiet} mt-8`}>
                <IconBrandDiscord className="h-5 w-5" aria-hidden="true" /> See the bot’s commands
              </Link>
            </div>
            <BotExchange />
          </div>
        </section>

        {/* Setup */}
        <section className="border-t border-white/[0.06]">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <h2 style={DISPLAY} className="text-4xl font-bold leading-[1.02] tracking-[-0.03em] text-white sm:text-5xl">Ready before your next training</h2>
            <ol className="mt-14 grid gap-10 md:grid-cols-3">
              {[
                ["Create your workspace", "Sign in with Roblox and enter your group ID. Your group’s ranks come across as roles."],
                ["Connect your game", "Add the activity script from workspace settings. Time in game starts counting the next time staff play."],
                ["Bring your team in", "Staff sign in and see what their rank allows. Add the Discord bot to your server too, if you like."],
              ].map(([t, d], i) => (
                <li key={t} className="border-t border-white/[0.1] pt-6">
                  <span style={DISPLAY} className="text-5xl font-bold tabular-nums text-[#D66C18]">{i + 1}</span>
                  <h3 className="mt-4 text-lg font-semibold text-white">{t}</h3>
                  <p className="mt-2 leading-relaxed text-zinc-400">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* FAQ */}
        <section className="border-t border-white/[0.06]">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-24 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <h2 style={DISPLAY} className="text-4xl font-bold tracking-[-0.03em] text-white sm:text-5xl">Questions</h2>
              <p className="mt-4 text-zinc-400">
                More in the <Link href="/help" className="text-white underline underline-offset-4">help center</Link>
                {DISCORD && <>, or ask us on <a href={DISCORD} target="_blank" rel="noopener noreferrer" className="text-white underline underline-offset-4">Discord</a></>}.
              </p>
            </div>
            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-medium text-white">
                    {q}
                    <IconChevronDown className="h-5 w-5 shrink-0 text-zinc-500 transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <p className="mt-3 max-w-2xl leading-relaxed text-zinc-400">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Closing + credits */}
        <section className="border-t border-white/[0.06] bg-[#D66C18]">
          <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-20 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 style={DISPLAY} className="max-w-xl text-4xl font-bold leading-[1.02] tracking-[-0.03em] text-white sm:text-5xl">
                Give your staff team a home base
              </h2>
              <p className="mt-4 text-white/80">Free for every group, and set up in minutes.</p>
            </div>
            <Link href={primary.href} className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[#11141a] px-6 py-3.5 font-semibold text-white hover:bg-black">
              {primary.label}
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-14" aria-labelledby="credits-heading">
          <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <h2 id="credits-heading" className="font-semibold text-white">Built on open source</h2>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
                Crewbase is a fork of <strong className="text-zinc-200">Firefli</strong> by Cloudysatrn and Max Croft, which grew out of{" "}
                <strong className="text-zinc-200">Orbit</strong> by Planetary and the original <strong className="text-zinc-200">Tovy</strong> project. Thank you to everyone
                who built them. Like them, Crewbase is open source under GPL-3.0.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/credits" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-200">See all credits</Link>
              <a href={SOURCE} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/5">View the source code</a>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <img src="/wlogo.svg" alt="Crewbase" className="h-7 w-auto" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-zinc-500">Free, open-source staff management for Roblox groups.</p>
          </div>
          {[
            ["Product", [["Features", "/#features"], ["Plans", "/plans"], ["Discord bot", "/bot"], ["What’s new", "/changelog"], ["Status", "/status"]]],
            ["Resources", [["Help center", "/help"], ["Report a problem", "/report"], ["Credits", "/credits"], ["Source code", SOURCE], ...(DISCORD ? [["Discord", DISCORD]] : [])]],
            ["Legal", [["Terms of Service", "/terms"], ["Privacy Policy", "/privacy"], ["License (GPL-3.0)", "https://www.gnu.org/licenses/gpl-3.0.html"]]],
          ].map(([title, links]) => (
            <div key={title as string}>
              <p className="text-sm font-semibold text-white">{title as string}</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {(links as string[][]).map(([label, href]) => (
                  <li key={label}>
                    {href.startsWith("http") ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-white">{label}</a>
                    ) : (
                      <Link href={href} className="text-zinc-400 hover:text-white">{label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-white/[0.06]">
          <div className="mx-auto max-w-6xl space-y-2 px-5 py-8 text-xs leading-relaxed text-zinc-500">
            <p>© {new Date().getFullYear()} Crewbase. Crewbase is an independent hobby project based on Firefli, Orbit and Tovy, licensed under the GNU General Public License v3.0.</p>
            <p>
              Crewbase isn’t affiliated with, endorsed by or sponsored by Roblox Corporation, Discord Inc., Bloxlink or any other company or community.
              Roblox is a trademark of Roblox Corporation, and Discord is a trademark of Discord Inc. All other names and logos belong to their owners.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
