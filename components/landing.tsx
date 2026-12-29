import Head from "next/head";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRecoilState } from "recoil";
import BlockField, { type Look } from "@/components/blockfield";
import { themeState } from "@/state/theme";
import { IconCalendarEvent, IconClockHour4, IconMoon, IconStairsUp, IconSun } from "@tabler/icons-react";
import { SOURCE_URL } from "@/utils/source";

/**
 * The Crewbase landing page: one screen that says what Crewbase is and gets people started.
 * The artwork is a field of blocks that rises into a hill. The lit blocks are staff on shift.
 * The full tour of features lives at /features.
 */

export type LandingMode = "checking" | "login" | "setup" | "loggedIn";
type Props = { mode: LandingMode; displayName?: string; avatar?: string; workspaceHref?: string };

const POINTS = [
  { icon: IconClockHour4, title: "Time in game", text: "Counted for every staff member, automatically." },
  { icon: IconCalendarEvent, title: "Shifts and trainings", text: "Scheduled, claimed and posted to Discord." },
  { icon: IconStairsUp, title: "Ranks and records", text: "Promotions, notes and cases in one place." },
];

// Example staff for the "on shift now" card
const SHIFT: [string, string][] = [
  ["MO", "#0d7a4f"],
  ["JT", "#2563eb"],
  ["SP", "#b45309"],
  ["AK", "#7c3aed"],
  ["RL", "#be185d"],
];

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function Landing({ mode, displayName, avatar, workspaceHref = "/workspaces" }: Props) {
  // One light/dark switch for the whole site
  const [theme, setTheme] = useRecoilState(themeState);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const look: Look = mounted && theme === "light" ? "light" : "dark";
  const toggleLook = () => {
    const next = look === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("theme", next);
    } catch {}
  };

  const dark = look === "dark";
  const t = {
    page: dark ? "bg-[#0c0f0d] text-[#e8ece8]" : "bg-[#f5f6f3] text-[#1a1d1a]",
    muted: dark ? "text-[#9aa59d]" : "text-[#5d655f]",
    faint: dark ? "text-[#77827a]" : "text-[#6b736d]",
    link: dark ? "text-[#c9d2cb] hover:text-white" : "text-[#3c433e] hover:text-black",
    second: dark ? "bg-[#1a201c] text-white hover:bg-[#232b26] ring-1 ring-white/[0.06]" : "bg-white text-[#141714] hover:bg-[#eceee9] ring-1 ring-black/[0.08]",
    chip: dark ? "bg-white/[0.06] text-[#c9d2cb] ring-1 ring-white/[0.08]" : "bg-white text-[#3c433e] ring-1 ring-black/[0.07]",
    fadeX: dark ? "from-[#0c0f0d] via-[#0c0f0d]/80" : "from-[#f5f6f3] via-[#f5f6f3]/80",
    fadeY: dark ? "from-[#0c0f0d]" : "from-[#f5f6f3]",
  };

  const btn = "flex h-[52px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-full px-3 sm:px-7 text-[15px] font-semibold transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-crew-400/50";

  return (
    <div className={`relative flex min-h-[100svh] flex-col overflow-hidden antialiased ${t.page}`}>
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
        <meta name="theme-color" content={dark ? "#0c0f0d" : "#f5f6f3"} />
      </Head>

      {/* Artwork: the right half on a computer, a band across the top on a phone */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[44svh] lg:inset-y-0 lg:left-[34%] lg:right-0 lg:h-auto">
        <BlockField look={look} />
        <div className={`absolute inset-y-0 left-0 hidden w-2/5 bg-gradient-to-r to-transparent lg:block ${t.fadeX}`} />
        <div className={`absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t to-transparent lg:h-1/4 ${t.fadeY}`} />
        <div className={`absolute inset-x-0 top-0 h-24 bg-gradient-to-b to-transparent ${t.fadeY}`} />
      </div>

      {/* Top bar */}
      <header className="relative z-10 flex h-20 items-center justify-between px-5 sm:px-8">
        <Link href="/" aria-label="Crewbase home" className="flex items-center gap-2.5">
          <img src={dark ? "/crewbase-mark-white.svg" : "/crewbase-mark.svg"} alt="" className="h-8 w-8" />
          <span className="font-display text-xl font-extrabold tracking-tight">Crewbase</span>
        </Link>
        <nav className="flex items-center gap-1 text-sm font-medium">
          <Link href="/features" className={`hidden rounded-full px-3.5 py-2 sm:block ${t.link}`}>Features</Link>
          <Link href="/plans" className={`hidden rounded-full px-3.5 py-2 sm:block ${t.link}`}>Plans</Link>
          <Link href="/bot" className={`hidden rounded-full px-3.5 py-2 md:block ${t.link}`}>Discord bot</Link>
          <Link href="/help" className={`hidden rounded-full px-3.5 py-2 md:block ${t.link}`}>Help</Link>
          <button
            onClick={toggleLook}
            aria-label={dark ? "Switch to the light look" : "Switch to the dark look"}
            title={dark ? "Light look" : "Dark look"}
            className={`ml-1 flex h-10 w-10 items-center justify-center rounded-full ${t.chip}`}
          >
            {dark ? <IconSun className="h-[18px] w-[18px]" /> : <IconMoon className="h-[18px] w-[18px]" />}
          </button>
          {mode === "login" && (
            <Link href="/login" className={`ml-1 rounded-full px-5 py-2.5 font-semibold ${t.second}`}>
              Log in
            </Link>
          )}
        </nav>
      </header>

      {/* Hero */}
      <main className="relative z-10 flex flex-1 items-end px-5 pb-10 pt-[30svh] sm:px-8 lg:items-center lg:pb-14 lg:pt-0 lg:pl-[7vw]">
        <div className="w-full max-w-[600px]">
          <p className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-medium ${t.chip}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-crew-400" aria-hidden="true" />
            Free for every Roblox group
          </p>
          <h1 className="mt-6 font-display text-[44px] font-extrabold leading-[0.98] tracking-[-0.04em] sm:text-[64px] lg:text-[68px]">
            Run your staff team like a crew.
          </h1>
          <p className={`mt-5 max-w-[440px] text-[17px] leading-relaxed ${t.muted}`}>
            Shifts, time in game, ranks and records for your Roblox group, all in one place.
          </p>

          <div className="mt-9 grid grid-cols-2 gap-3 sm:flex sm:items-center">
            {mode === "loggedIn" ? (
              <Link href={workspaceHref} className={`${btn} col-span-2 bg-crew-500 text-white hover:bg-crew-600 sm:col-span-1`}>
                {avatar ? <img src={avatar} alt="" className="-ml-2 h-7 w-7 rounded-full bg-black/20" /> : null}
                Open your workspace
              </Link>
            ) : mode === "setup" ? (
              <Link href="/welcome" className={`${btn} col-span-2 bg-crew-500 text-white hover:bg-crew-600 sm:col-span-1`}>Set up Crewbase</Link>
            ) : (
              <Link href="/login?mode=signup" className={`${btn} bg-crew-500 text-white hover:bg-crew-600`}>
                Get started free
              </Link>
            )}
            <Link href="/features" className={`${btn} ${t.second} ${mode === "loggedIn" || mode === "setup" ? "col-span-2 sm:col-span-1" : ""}`}>Take the tour</Link>
          </div>
          {mode === "loggedIn" && <p className={`mt-3 text-sm ${t.faint}`}>Signed in as {displayName || "you"}</p>}
          {mode === "setup" && <p className={`mt-3 text-sm ${t.faint}`}>The first person to finish setup becomes this site’s owner.</p>}

          {/* What it does, in three lines */}
          <ul className={`mt-12 grid max-w-[560px] gap-5 border-t pt-7 text-sm sm:grid-cols-3 ${dark ? "border-white/[0.08]" : "border-black/[0.08]"}`}>
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3 sm:block">
                <Icon className="h-5 w-5 shrink-0 text-crew-400" aria-hidden="true" />
                <div className="sm:mt-3">
                  <p className="font-semibold">{title}</p>
                  <p className={`mt-0.5 leading-snug ${t.faint}`}>{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </main>

      {/* A small example card sitting on the blocks: who's on shift */}
      <div
        aria-hidden="true"
        className={`absolute bottom-[16vh] right-[7vw] z-10 hidden w-[290px] rounded-[22px] p-5 backdrop-blur-md xl:block ${
          dark ? "bg-[#111613]/85 ring-1 ring-white/[0.08] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)]" : "bg-white/90 ring-1 ring-black/[0.06] shadow-[0_24px_60px_-24px_rgba(16,40,28,0.35)]"
        }`}
      >
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-semibold">On shift now</p>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-crew-400">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-crew-400" />
            12 in game
          </span>
        </div>
        <div className="mt-4 flex -space-x-2">
          {SHIFT.map(([initials, colour]) => (
            <span key={initials} className={`flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-bold text-white ring-2 ${dark ? "ring-[#111613]" : "ring-white"}`} style={{ backgroundColor: colour }}>
              {initials}
            </span>
          ))}
          <span className={`flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-bold ring-2 ${dark ? "bg-[#1f2722] text-[#c9d2cb] ring-[#111613]" : "bg-[#eceee9] text-[#3c433e] ring-white"}`}>+7</span>
        </div>
        <div className={`mt-4 rounded-2xl px-3.5 py-3 text-[13px] ${dark ? "bg-white/[0.04]" : "bg-[#f5f6f3]"}`}>
          <p className="font-semibold">Moderator training, 8:00 PM</p>
          <p className={`mt-0.5 ${t.faint}`}>3 of 8 spots left</p>
        </div>
      </div>

      {/* Footer: the credits stay visible */}
      <footer className={`relative z-10 flex flex-wrap items-center gap-x-5 gap-y-2 px-5 pb-6 text-[13px] sm:px-8 sm:pr-28 ${t.faint}`}>
        <span className="mr-auto">
          Open source, based on Firefli, Orbit and Tovy.{" "}
          <Link href="/credits" className={`font-medium ${t.link}`}>Credits</Link>
        </span>
        <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className={t.link}>Source</a>
        <Link href="/status" className={t.link}>Status</Link>
        <Link href="/terms" className={t.link}>Terms</Link>
        <Link href="/privacy" className={t.link}>Privacy</Link>
      </footer>
    </div>
  );
}
