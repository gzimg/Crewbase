import Head from "next/head";
import Link from "next/link";
import Router from "next/router";
import { PageArt } from "@/components/blockfield";
import ThemeToggle from "@/components/ThemeToggle";

/** The full-screen page for errors (404, 403, 500), in the landing page's style. */
export default function ErrorScreen({ code, title, text }: { code: string; title: string; text: string }) {
  return (
    <div className="relative flex min-h-[100svh] flex-col overflow-hidden bg-[#f5f6f3] text-[#1a1d1a] antialiased dark:bg-[#0c0f0d] dark:text-[#e8ece8]">
      <Head>
        <title>{`${title} - Crewbase`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <PageArt className="inset-x-0 top-0 h-[46svh] lg:inset-y-0 lg:left-[34%] lg:h-auto" />
      <header className="relative z-10 flex h-20 items-center justify-between px-5 sm:px-8">
        <Link href="/" aria-label="Crewbase home" className="flex items-center gap-2.5">
          <img src="/crewbase-mark.svg" alt="" className="h-8 w-8 dark:hidden" />
          <img src="/crewbase-mark-white.svg" alt="" className="hidden h-8 w-8 dark:block" />
          <span className="font-display text-xl font-extrabold tracking-tight">Crewbase</span>
        </Link>
        <ThemeToggle round />
      </header>
      <main className="relative z-10 flex flex-1 items-end px-5 pb-16 pt-[30svh] sm:px-8 lg:items-center lg:pl-[7vw] lg:pt-0">
        <div className="max-w-[520px]">
          <p className="font-display text-[88px] font-extrabold leading-none tracking-[-0.05em] text-crew-500 sm:text-[120px]">{code}</p>
          <h1 className="mt-4 text-[34px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[44px]">{title}</h1>
          <p className="mt-4 max-w-[420px] text-[17px] leading-relaxed text-[#5d655f] dark:text-[#9aa59d]">{text}</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link href="/" className="flex h-[52px] items-center justify-center rounded-full bg-crew-500 px-7 text-[15px] font-semibold text-white hover:bg-crew-600">
              Go to the homepage
            </Link>
            <button
              onClick={() => Router.back()}
              className="flex h-[52px] items-center justify-center rounded-full bg-white px-7 text-[15px] font-semibold text-[#141714] ring-1 ring-black/[0.08] hover:bg-[#eceee9] dark:bg-[#1a201c] dark:text-white dark:ring-white/[0.06] dark:hover:bg-[#232b26]"
            >
              Go back
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
