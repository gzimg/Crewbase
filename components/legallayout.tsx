import Head from "next/head";
import Link from "next/link";
import { LEGAL } from "@/utils/legal";
import PublicNav from "@/components/publicnav";
import { PageArt } from "@/components/blockfield";


/** Shared layout for the Terms of Service and Privacy Policy pages. */
export default function LegalLayout({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#f5f6f3] text-zinc-700 antialiased dark:bg-[#0c0f0d] dark:text-zinc-300">
      <PageArt className="right-0 top-0 h-[360px] w-full opacity-50 sm:w-[60%] sm:opacity-90" />
      <Head>
        <title>{`${title} - Crewbase`}</title>
      </Head>
      <PublicNav />
      <main className="relative mx-auto max-w-3xl px-5 pb-20 pt-10 sm:pt-16">
        <h1 className="text-5xl font-extrabold leading-[1] tracking-[-0.04em] text-zinc-950 dark:text-white">{title}</h1>
        <p className="mt-4 text-sm text-zinc-500">Effective {LEGAL.effectiveDate}</p>
        <div className="legal-body mt-10 space-y-5 rounded-[28px] bg-white p-7 text-[15px] leading-relaxed ring-1 ring-zinc-900/5 sm:p-10 dark:bg-zinc-900 dark:ring-white/[0.06] [&_a]:font-medium [&_a]:text-crew-700 [&_a]:underline [&_a]:underline-offset-2 dark:[&_a]:text-crew-300 [&_h2]:mt-12 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-zinc-950 dark:[&_h2]:text-white [&_h3]:mt-6 [&_h3]:font-semibold [&_h3]:text-zinc-900 dark:[&_h3]:text-white [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_strong]:text-zinc-900 dark:[&_strong]:text-white [&_ul]:space-y-2">
          {children}
        </div>
        <div className="mt-6 flex gap-2 text-sm">
          <Link href="/terms" className="rounded-full border border-zinc-900/10 px-4 py-2 font-medium text-zinc-700 hover:bg-white dark:border-white/10 dark:text-zinc-300 dark:hover:bg-zinc-900">Terms of Service</Link>
          <Link href="/privacy" className="rounded-full border border-zinc-900/10 px-4 py-2 font-medium text-zinc-700 hover:bg-white dark:border-white/10 dark:text-zinc-300 dark:hover:bg-zinc-900">Privacy Policy</Link>
        </div>
      </main>
      <footer className="border-t border-zinc-900/10 dark:border-white/[0.06]">
        <p className="mx-auto max-w-6xl px-5 py-8 text-xs text-zinc-500">
          Crewbase is an independent hobby project. It is not affiliated with, endorsed by or sponsored by Roblox Corporation
          or Discord Inc. See our <Link href="/credits" className="underline">credits</Link>.
        </p>
      </footer>
    </div>
  );
}

/** The contact email as a link, or a clear notice if it hasn't been set. */
export function ContactEmail() {
  if (!LEGAL.contactEmail) return <strong>the contact email listed by the site operator</strong>;
  return <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>;
}
