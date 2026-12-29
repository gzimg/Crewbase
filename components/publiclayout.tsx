import Head from "next/head";
import Link from "next/link";
import PublicNav from "@/components/publicnav";
import { PageArt } from "@/components/blockfield";

/** Shared frame for public pages (help, status, what's new), matching the homepage. */
export default function PublicLayout({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#f5f6f3] text-zinc-800 antialiased dark:bg-[#0c0f0d] dark:text-zinc-100">
      <PageArt className="right-0 top-0 h-[420px] w-full opacity-60 sm:w-[64%] sm:opacity-100" />
      <Head>
        <title>{`${title} - Crewbase`}</title>
      </Head>
      <PublicNav />
      <main className="relative mx-auto max-w-4xl px-5 pb-20 pt-10 sm:pt-16">
        <h1 className="text-5xl font-extrabold leading-[1] tracking-[-0.04em] text-zinc-950 sm:text-6xl dark:text-white">{title}</h1>
        {intro && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">{intro}</p>}
        <div className="mt-12">{children}</div>
      </main>
      <footer className="relative border-t border-zinc-900/10 dark:border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-5 py-8 text-sm text-zinc-500">
          <span className="mr-auto text-zinc-600 dark:text-zinc-400">© {new Date().getFullYear()} Crewbase. Based on Firefli, Orbit and Tovy.</span>
          <Link href="/terms" className="hover:text-zinc-900 dark:hover:text-white">Terms</Link>
          <Link href="/privacy" className="hover:text-zinc-900 dark:hover:text-white">Privacy</Link>
          <Link href="/status" className="hover:text-zinc-900 dark:hover:text-white">Status</Link>
          <Link href="/credits" className="font-semibold text-zinc-800 hover:text-zinc-950 dark:text-zinc-200 dark:hover:text-white">Credits</Link>
        </div>
      </footer>
    </div>
  );
}
