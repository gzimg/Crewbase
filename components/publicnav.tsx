import Link from "next/link";
import { useRouter } from "next/router";
import ThemeToggle from "@/components/ThemeToggle";

const LINKS: [string, string][] = [
  ["Features", "/features"],
  ["Plans", "/plans"],
  ["Discord bot", "/bot"],
  ["What’s new", "/changelog"],
  ["Help", "/help"],
];

/** The header every public page shares, matching the landing page: mark and name, links, the light/dark switch and a way in. */
export default function PublicNav() {
  const router = useRouter();
  return (
    <header className="sticky top-0 z-30 bg-[#f5f6f3]/85 backdrop-blur-md dark:bg-[#0c0f0d]/80">
      <nav className="flex h-20 items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" aria-label="Crewbase home" className="flex shrink-0 items-center gap-2.5 text-zinc-950 dark:text-white">
          <img src="/crewbase-mark.svg" alt="" className="h-8 w-8 dark:hidden" />
          <img src="/crewbase-mark-white.svg" alt="" className="hidden h-8 w-8 dark:block" />
          <span className="font-display text-xl font-extrabold tracking-tight">Crewbase</span>
        </Link>
        <div className="flex items-center gap-1 text-sm font-medium">
          {LINKS.map(([label, href]) => {
            const current = router.pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={current ? "page" : undefined}
                className={`hidden rounded-full px-3.5 py-2 lg:block ${
                  current
                    ? "bg-zinc-950/[0.06] text-zinc-950 dark:bg-white/[0.08] dark:text-white"
                    : "text-[#3c433e] hover:text-black dark:text-[#c9d2cb] dark:hover:text-white"
                }`}
              >
                {label}
              </Link>
            );
          })}
          <ThemeToggle round />
          <Link href="/workspaces" className="ml-1 shrink-0 rounded-full bg-crew-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-crew-600">
            Open Crewbase
          </Link>
        </div>
      </nav>
    </header>
  );
}
