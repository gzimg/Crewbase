import Head from "next/head";
import { SOURCE_URL } from "@/utils/source";
import Link from "next/link";
import { IconBrandDiscord, IconCheck, IconChevronDown, IconCircleDashed, IconArrowUpRight } from "@tabler/icons-react";

export type LandingMode = "checking" | "login" | "setup" | "loggedIn";
type LandingProps = { mode: LandingMode; displayName?: string; avatar?: string; workspaceHref?: string };

const SOURCE = SOURCE_URL;
const DISCORD = process.env.NEXT_PUBLIC_DISCORD_INVITE || "";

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
  ["Track", ["Activity from your game", "Quotas", "Leaderboards", "Streaks and milestones", "Best times to host", "Insights"]],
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

/** The hero picture: a staff member's promotion path inside a Crewbase workspace, with the Discord bot answering beside it. */
function Showcase() {
  return (
    <div className="relative" aria-hidden="true">
      <div className="overflow-hidden rounded-[22px] border border-zinc-900/10 bg-white text-left shadow-xl">
        {/* window bar */}
        <div className="flex items-center gap-3 border-b border-zinc-900/[0.07] px-4 py-3">
          <img src="/crewbase-mark.svg" alt="" className="h-6 w-6" />
          <span className="text-sm font-semibold text-zinc-900">Harbor City Roleplay</span>
          <span className="hidden whitespace-nowrap rounded-full bg-crew-50 px-2 py-0.5 text-[11px] font-semibold text-crew-700 sm:inline">Promotion paths</span>
        </div>
        <div className="grid sm:grid-cols-[200px_1fr]">
          {/* rank ladder */}
          <ol className="hidden border-r border-zinc-900/[0.07] bg-zinc-50 py-3 sm:block">
            {LADDER.map((r) => (
              <li
                key={r.rank}
                className={`flex items-center gap-3 py-2.5 pl-4 pr-4 text-sm ${
                  r.current ? "bg-white font-semibold text-zinc-900 shadow-[inset_3px_0_0_#0d7a4f]" : r.next ? "font-medium text-crew-700" : "text-zinc-500"
                }`}
              >
                <span className="w-8 text-right text-xs tabular-nums text-zinc-400">{r.rank}</span>
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${r.current ? "bg-zinc-900" : r.next ? "border-2 border-crew-600" : "bg-zinc-300"}`}
                />
                <span className="whitespace-nowrap">{r.name}</span>
              </li>
            ))}
          </ol>

          {/* path */}
          <div className="min-w-0 p-5 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-600 text-sm font-semibold text-white">MO</span>
              <div className="min-w-0">
                <p className="truncate font-semibold text-zinc-900">mira_ops</p>
                <p className="text-sm text-zinc-500">Moderator, working towards Senior moderator</p>
              </div>
            </div>
            <div className="mt-6">
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium text-zinc-700">3 of 4 done</span>
                <span className="tabular-nums text-zinc-500">75%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-100">
                <div className="h-full w-3/4 rounded-full bg-crew-600" />
              </div>
            </div>
            <ul className="mt-5 space-y-1">
              {PATH_STEPS.map((s) => (
                <li key={s.label} className="flex items-start gap-3 rounded-xl px-2 py-2">
                  {s.done ? (
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-crew-100 text-crew-700">
                      <IconCheck className="h-3.5 w-3.5" stroke={3} />
                    </span>
                  ) : (
                    <IconCircleDashed className="mt-0.5 h-5 w-5 shrink-0 text-zinc-400" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${s.done ? "text-zinc-600" : "font-medium text-zinc-900"}`}>{s.label}</span>
                    <span className="block text-xs text-zinc-500">{s.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Discord bot card, overlapping */}
      <div className="relative mx-auto mt-4 w-full max-w-sm rounded-[20px] bg-[#1e1f24] p-4 text-left text-[14px] shadow-2xl ring-1 ring-black/10 sm:absolute sm:-bottom-10 sm:-right-6 sm:mt-0 sm:w-80 lg:-right-14">
        <div className="flex gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500 text-[11px] font-semibold text-white">RK</span>
          <p className="text-zinc-300">
            <span className="font-semibold text-white">Riley_K</span>
            <br />
            <span className="rounded bg-[#5865F2]/25 px-1 text-[#c9cdfb]">/activity</span> member: @mira_ops
          </p>
        </div>
        <div className="mt-3 flex gap-2.5">
          <img src="/crewbase-mark-white.svg" alt="" className="h-8 w-8 shrink-0 rounded-full bg-crew-600 p-1.5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm">
              <span className="font-semibold text-white">Crewbase</span>{" "}
              <span className="rounded bg-[#5865F2] px-1 py-px text-[10px] font-semibold text-white">APP</span>
            </p>
            <div className="mt-1.5 rounded border-l-4 border-crew-500 bg-black/20 px-3 py-2.5">
              <p className="font-semibold text-white">mira_ops this week</p>
              <dl className="mt-2 grid grid-cols-3 gap-3 text-xs">
                <div><dt className="text-zinc-400">In game</dt><dd className="mt-0.5 font-semibold tabular-nums text-white">14h 20m</dd></div>
                <div><dt className="text-zinc-400">Quota</dt><dd className="mt-0.5 font-semibold text-emerald-400">Met</dd></div>
                <div><dt className="text-zinc-400">Sessions</dt><dd className="mt-0.5 font-semibold tabular-nums text-white">3</dd></div>
              </dl>
            </div>
          </div>
        </div>
      </div>
      <p className="sr-only">
        An example promotion path: a moderator has met three of four requirements to become a senior moderator, and the Discord bot shows their week.
      </p>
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

  const btnPrimary =
    "inline-flex items-center justify-center gap-2 rounded-full bg-crew-600 px-7 py-3.5 text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgb(13_122_79/0.7)] hover:bg-crew-700";
  const btnOutline =
    "inline-flex items-center justify-center gap-2 rounded-full border-2 border-zinc-900 px-7 py-3 text-[15px] font-semibold text-zinc-900 hover:bg-zinc-900 hover:text-white";
  const navLink = "rounded-full px-4 py-2 text-zinc-600 hover:bg-white hover:text-zinc-900";

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f5f6f3] text-zinc-700 antialiased">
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
        <meta name="theme-color" content="#f5f6f3" />
      </Head>

      {/* Nav */}
      <header className="sticky top-0 z-30 bg-[#f5f6f3]/90 backdrop-blur">
        <nav className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-5">
          <Link href="/" aria-label="Crewbase home" className="shrink-0">
            <img src="/logo.svg" alt="Crewbase" className="h-7 w-auto" />
          </Link>
          <div className="hidden items-center gap-0.5 rounded-full bg-zinc-200/60 p-1 text-sm font-medium md:flex">
            <a href="#week" className={navLink}>How it works</a>
            <a href="#features" className={navLink}>Features</a>
            <Link href="/plans" className={navLink}>Plans</Link>
            <Link href="/bot" className={navLink}>Discord bot</Link>
            <Link href="/help" className={navLink}>Help</Link>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-sm">
            {mode === "loggedIn" ? (
              <Link href={workspaceHref} className="flex items-center gap-2 rounded-full bg-zinc-900 py-1.5 pl-1.5 pr-4 font-semibold text-white hover:bg-black">
                {avatar ? <img src={avatar} alt="" aria-hidden="true" className="h-7 w-7 rounded-full bg-zinc-700" /> : <span className="h-7 w-7 rounded-full bg-zinc-700" aria-hidden="true" />}
                <span className="max-w-[140px] truncate">{displayName || "Your workspaces"}</span>
              </Link>
            ) : mode === "checking" ? (
              <span className="h-10 w-36" aria-hidden="true" />
            ) : (
              <>
                <Link href="/login" className="rounded-full px-4 py-2.5 font-semibold text-zinc-900 hover:bg-white">Log in</Link>
                <Link href={primary.href} className="rounded-full bg-zinc-900 px-5 py-2.5 font-semibold text-white hover:bg-black">Get started</Link>
              </>
            )}
          </div>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-5 pb-28 pt-12 text-center sm:pt-20">
          <p className="inline-flex items-center gap-2 rounded-full border border-zinc-900/10 bg-white px-4 py-1.5 text-sm font-medium text-zinc-700 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-crew-500" aria-hidden="true" />
            Free for every Roblox group
          </p>
          <h1 className="mx-auto mt-8 max-w-4xl font-display text-[46px] font-extrabold leading-[0.95] tracking-[-0.045em] text-zinc-950 sm:text-[84px]">
            The staff office for your Roblox group
          </h1>
          <p className="mx-auto mt-7 max-w-2xl text-lg leading-relaxed text-zinc-600 sm:text-xl">
            Crewbase counts your staff’s time in game, runs your shifts, keeps your HR records and shows everyone exactly what their next promotion takes.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href={primary.href} className={btnPrimary}>{primary.label}</Link>
            <Link href="/bot" className={btnOutline}>
              <IconBrandDiscord className="h-5 w-5" aria-hidden="true" /> Add the Discord bot
            </Link>
          </div>
          {mode === "setup" ? (
            <p className="mt-5 text-sm text-zinc-500">The first person to finish setup becomes this site’s owner.</p>
          ) : (
            <p className="mt-5 text-sm text-zinc-500">Open source. Staff sign in with Roblox, nothing to install.</p>
          )}

          <div className="mx-auto mt-20 max-w-5xl rounded-[32px] bg-gradient-to-b from-crew-100/80 to-crew-50/30 px-4 pb-16 pt-10 sm:px-12 sm:pb-20 sm:pt-14">
            <div className="mx-auto max-w-3xl">
              <Showcase />
            </div>
          </div>
        </section>

        {/* A week */}
        <section id="week" className="scroll-mt-24 bg-white">
          <div className="mx-auto max-w-6xl px-5 py-24 sm:py-28">
            <div className="max-w-2xl">
              <h2 className="text-4xl font-extrabold leading-[1] text-zinc-950 sm:text-6xl">A week on a staff team, with Crewbase</h2>
              <p className="mt-5 text-lg leading-relaxed text-zinc-600">
                From the first shift on Monday to promotions on Sunday, here’s the busywork Crewbase takes off your leadership team.
              </p>
            </div>
            <ol className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
              {WEEK.map((d, i) => (
                <li
                  key={d.day}
                  className={`flex flex-col rounded-[20px] p-5 ${i === 6 ? "bg-crew-600 text-white" : "bg-[#f5f6f3]"}`}
                >
                  <span className={`text-sm font-bold ${i === 6 ? "text-crew-100" : "text-zinc-400"}`}>{d.day}</span>
                  <h3 className={`mt-8 font-semibold leading-snug ${i === 6 ? "text-white" : "text-zinc-900"}`}>{d.title}</h3>
                  <p className={`mt-2 text-sm leading-relaxed ${i === 6 ? "text-crew-50/90" : "text-zinc-600"}`}>{d.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Signature features */}
        <section className="mx-auto grid max-w-6xl items-center gap-16 px-5 py-24 sm:py-28 lg:grid-cols-2">
          <div>
            <h2 className="text-4xl font-extrabold leading-[1.02] text-zinc-950 sm:text-5xl">No more “why did they get promoted and not me?”</h2>
            <p className="mt-6 text-lg leading-relaxed text-zinc-600">
              With <strong className="font-semibold text-zinc-900">promotion paths</strong>, you publish exactly what each rank takes: time in game,
              certifications, reviews and a clean record. Every staff member sees a live checklist, and leaders see who’s ready.
            </p>
            <p className="mt-4 text-lg leading-relaxed text-zinc-600">
              When someone moves on, their <strong className="font-semibold text-zinc-900">Staff Passport</strong> goes with them: one link showing their real
              roles, time on the team and recognition, straight from Crewbase. It’s off by default and always their choice.
            </p>
          </div>
          <div aria-hidden="true">
            <div className="mx-auto max-w-md rounded-[28px] bg-white p-7 shadow-xl ring-1 ring-zinc-900/5 sm:rotate-[1.5deg]">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-zinc-500">Staff Passport</p>
                <img src="/crewbase-mark.svg" alt="" className="h-6 w-6" />
              </div>
              <div className="mt-5 flex items-center gap-4">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-sky-600 text-lg font-semibold text-white">MO</span>
                <div>
                  <p className="font-display text-2xl font-extrabold tracking-[-0.03em] text-zinc-950">mira_ops</p>
                  <p className="flex items-center gap-1 text-sm text-crew-700">
                    <IconCheck className="h-3.5 w-3.5" stroke={3} /> Verified by Crewbase
                  </p>
                </div>
              </div>
              <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-zinc-900/10 pt-5 text-sm">
                <div><dt className="text-zinc-500">Highest rank</dt><dd className="font-semibold text-zinc-900">Senior moderator</dd></div>
                <div><dt className="text-zinc-500">On the team</dt><dd className="font-semibold text-zinc-900">1 year, 4 months</dd></div>
                <div><dt className="text-zinc-500">Time in game</dt><dd className="font-semibold tabular-nums text-zinc-900">412 hours</dd></div>
                <div><dt className="text-zinc-500">Certifications</dt><dd className="font-semibold text-zinc-900">Moderator, Trainer</dd></div>
                <div className="col-span-2"><dt className="text-zinc-500">Recognition</dt><dd className="font-semibold text-zinc-900">Staff of the Month, March and August</dd></div>
              </dl>
            </div>
          </div>
        </section>

        {/* Feature index */}
        <section id="features" className="scroll-mt-24 bg-zinc-950 text-zinc-400">
          <div className="mx-auto max-w-6xl px-5 py-24 sm:py-28">
            <h2 className="max-w-2xl text-4xl font-extrabold leading-[1] text-white sm:text-6xl">Everything else your team runs on</h2>
            <div className="mt-16 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
              {INDEX.map(([group, items]) => (
                <div key={group}>
                  <h3 className="font-display text-xl font-bold text-crew-300">{group}</h3>
                  <ul className="mt-5 space-y-3">
                    {items.map((it) => (
                      <li key={it} className="text-[15px] text-zinc-300">{it}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Setup */}
        <section className="mx-auto max-w-6xl px-5 py-24 sm:py-28">
          <h2 className="max-w-xl text-4xl font-extrabold leading-[1] text-zinc-950 sm:text-6xl">Ready before your next training</h2>
          <ol className="mt-14 grid gap-4 md:grid-cols-3">
            {[
              ["Create your workspace", "Sign in with Roblox and enter your group ID. Your group’s ranks come across as roles."],
              ["Connect your game", "Add the activity script from workspace settings. Time in game starts counting the next time staff play."],
              ["Bring your team in", "Staff sign in and see what their rank allows. Add the Discord bot to your server too, if you like."],
            ].map(([t, d], i) => (
              <li key={t} className="rounded-[24px] bg-white p-7 ring-1 ring-zinc-900/5">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-crew-600 font-display text-lg font-bold text-white">{i + 1}</span>
                <h3 className="mt-6 text-lg font-semibold text-zinc-900">{t}</h3>
                <p className="mt-2 leading-relaxed text-zinc-600">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Discord */}
        <section className="mx-auto max-w-6xl px-5">
          <div className="grid items-center gap-10 rounded-[32px] bg-[#5865F2] px-7 py-12 text-white sm:px-12 sm:py-16 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <h2 className="text-4xl font-extrabold leading-[1.02] sm:text-5xl">Ask Discord, get an answer from Crewbase</h2>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/85">
                Add the bot to your server and staff can check their activity, the leaderboard and upcoming sessions without opening the site.
                It can also verify members and give them roles that match their group rank.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
              <Link href="/bot" className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-[15px] font-semibold text-[#3c45c7] hover:bg-zinc-100">
                <IconBrandDiscord className="h-5 w-5" aria-hidden="true" /> See the bot’s commands
              </Link>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto grid max-w-6xl gap-10 px-5 py-24 sm:py-28 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 className="text-4xl font-extrabold text-zinc-950 sm:text-6xl">Questions</h2>
            <p className="mt-5 text-lg text-zinc-600">
              More in the <Link href="/help" className="font-semibold text-zinc-900 underline decoration-crew-500 decoration-2 underline-offset-4">help center</Link>
              {DISCORD && (
                <>
                  , or ask us on{" "}
                  <a href={DISCORD} target="_blank" rel="noopener noreferrer" className="font-semibold text-zinc-900 underline decoration-crew-500 decoration-2 underline-offset-4">Discord</a>
                </>
              )}
              .
            </p>
          </div>
          <div className="space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group rounded-[20px] bg-white px-6 py-5 ring-1 ring-zinc-900/5 open:shadow-md">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold text-zinc-900">
                  {q}
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 group-open:bg-crew-600 group-open:text-white">
                    <IconChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
                  </span>
                </summary>
                <p className="mt-3 max-w-2xl leading-relaxed text-zinc-600">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Closing */}
        <section className="mx-auto max-w-6xl px-5">
          <div className="flex flex-col items-start gap-8 rounded-[32px] bg-zinc-950 px-7 py-14 sm:px-14 sm:py-20 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="max-w-xl text-4xl font-extrabold leading-[1] text-white sm:text-6xl">Give your staff team a home base</h2>
              <p className="mt-5 text-lg text-zinc-400">Free for every group, and set up in minutes.</p>
            </div>
            <Link href={primary.href} className={`${btnPrimary} shrink-0`}>{primary.label}</Link>
          </div>
        </section>

        {/* Credits */}
        <section className="mx-auto max-w-6xl px-5 py-16" aria-labelledby="credits-heading">
          <div className="grid gap-6 rounded-[24px] border border-zinc-900/10 p-7 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <h2 id="credits-heading" className="font-sans text-base font-semibold tracking-normal text-zinc-900">Built on open source</h2>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-600">
                Crewbase is a fork of <strong className="text-zinc-900">Firefli</strong> by Cloudysatrn and Max Croft, which grew out of{" "}
                <strong className="text-zinc-900">Orbit</strong> by Planetary and the original <strong className="text-zinc-900">Tovy</strong> project. Thank you to everyone
                who built them. Like them, Crewbase is open source under GPL-3.0.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/credits" className="rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-black">See all credits</Link>
              <a href={SOURCE} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border border-zinc-900/15 px-5 py-2.5 text-sm font-semibold text-zinc-900 hover:bg-white">
                View the source code <IconArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-900/10">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <img src="/logo.svg" alt="Crewbase" className="h-7 w-auto" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-zinc-500">Free, open-source staff management for Roblox groups.</p>
          </div>
          {[
            ["Product", [["Features", "/#features"], ["Plans", "/plans"], ["Discord bot", "/bot"], ["What’s new", "/changelog"], ["Status", "/status"]]],
            ["Resources", [["Help center", "/help"], ["Report a problem", "/report"], ["Credits", "/credits"], ["Source code", SOURCE], ...(DISCORD ? [["Discord", DISCORD]] : [])]],
            ["Legal", [["Terms of Service", "/terms"], ["Privacy Policy", "/privacy"], ["License (GPL-3.0)", "https://www.gnu.org/licenses/gpl-3.0.html"]]],
          ].map(([title, links]) => (
            <div key={title as string}>
              <p className="text-sm font-semibold text-zinc-900">{title as string}</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {(links as string[][]).map(([label, href]) => (
                  <li key={label}>
                    {href.startsWith("http") ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="text-zinc-500 hover:text-zinc-900">{label}</a>
                    ) : (
                      <Link href={href} className="text-zinc-500 hover:text-zinc-900">{label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-zinc-900/10">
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
