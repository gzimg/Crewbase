import Link from "next/link";
import { useRouter } from "next/router";

const LINKS: [string, string][] = [
  ["Features", "/#features"],
  ["Plans", "/plans"],
  ["Discord bot", "/bot"],
  ["What’s new", "/changelog"],
  ["Help", "/help"],
];

/** The header every public page shares: logo, pill menu, and a way into the app. */
export default function PublicNav() {
  const router = useRouter();
  return (
    <header className="sticky top-0 z-30 bg-[#f5f6f3]/90 backdrop-blur dark:bg-zinc-950/90">
      <nav className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-5">
        <Link href="/" aria-label="Crewbase home" className="shrink-0">
          <img src="/logo.svg" alt="Crewbase" className="h-7 w-auto dark:hidden" />
          <img src="/wlogo.svg" alt="Crewbase" className="hidden h-7 w-auto dark:block" />
        </Link>
        <div className="hidden items-center gap-0.5 rounded-full bg-zinc-200/60 p-1 text-sm font-medium md:flex dark:bg-white/[0.06]">
          {LINKS.map(([label, href]) => {
            const current = router.pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={current ? "page" : undefined}
                className={`rounded-full px-4 py-2 ${
                  current
                    ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                    : "text-zinc-600 hover:bg-white hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </div>
        <Link href="/workspaces" className="shrink-0 rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-black dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200">
          Open Crewbase
        </Link>
      </nav>
    </header>
  );
}
