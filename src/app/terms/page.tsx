import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { SiteHeader } from "@/components/public/site-header";
import { db } from "@/lib/db/client";
import { termsVersions } from "@/lib/db/app-schema";
import { normalizeTermsSectionContent, termsSectionDefinitions } from "@/lib/terms/sections";

export const metadata: Metadata = {
  title: "Booking terms and conditions",
  description: "Read the current published booking terms for Kolkata Car Rental.",
  alternates: { canonical: "/terms" },
};

function formatPublishedDate(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

export default async function TermsPage() {
  const [currentVersion] = await db.select({
    id: termsVersions.id,
    versionNo: termsVersions.versionNo,
    content: termsVersions.contentJson,
    publishedAt: termsVersions.publishedAt,
  }).from(termsVersions).where(eq(termsVersions.isCurrent, true)).limit(1);
  const content = currentVersion ? normalizeTermsSectionContent(currentVersion.content) : null;

  return <>
    <SiteHeader />
    <main className="mx-auto min-h-[70vh] w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="mb-8 border-b border-border pb-6">
        <p className="text-sm font-semibold text-accent">Kolkata Car Rental</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Booking terms and conditions</h1>
        {currentVersion ? <p className="mt-3 text-sm text-text-muted">Current published version {currentVersion.versionNo}{currentVersion.publishedAt != null ? ` · Published ${formatPublishedDate(currentVersion.publishedAt)}` : ""}</p> : <p className="mt-3 text-sm text-text-muted">There are no published booking terms yet.</p>}
      </header>

      {currentVersion && content ? <div className="space-y-4">
        {termsSectionDefinitions.map(({ key, title }) => <section key={key} className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-7 text-text-muted">{content[key]}</p>
        </section>)}
      </div> : <section className="rounded-2xl border border-border bg-bg p-5 shadow-sm">
        <p className="text-sm leading-6 text-text-muted">The owner has not published readable booking terms yet. Booking submissions will be available after the current terms are published.</p>
      </section>}

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Back to home</Link>
        {currentVersion && <Link href="/book" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-4 text-sm font-semibold text-btn-text">Book a car</Link>}
      </div>
    </main>
    <footer className="border-t border-border bg-bg px-4 py-5 text-center text-sm text-text-muted">Kolkata Car Rental · Current booking terms · Version {currentVersion?.versionNo ?? "not published"}</footer>
  </>;
}
