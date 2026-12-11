import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { DeleteHandoverForm, HandoverForm, HandoverSectionToggle } from "@/components/admin/handover-forms";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { handoverPhotos, siteSettings } from "@/lib/db/app-schema";

export default async function AdminHandoversPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const [entries, [sectionSetting]] = await Promise.all([
    db.select().from(handoverPhotos).orderBy(asc(handoverPhotos.sortOrder), asc(handoverPhotos.customerName)),
    db.select({ value: siteSettings.valueJson }).from(siteSettings).where(eq(siteSettings.key, "handovers_enabled")).limit(1),
  ]);
  const sectionEnabled = typeof sectionSetting?.value === "boolean" ? sectionSetting.value : true;

  return <div className="mx-auto w-full max-w-6xl space-y-6">
    <div className="flex flex-wrap gap-3">
      <Link href="/admin/content/reviews" className="inline-flex min-h-11 items-center font-semibold text-accent">Manage reviews</Link>
      <Link href="/admin/content/spots" className="inline-flex min-h-11 items-center font-semibold text-accent">Manage famous spots</Link>
      <Link href="/admin" className="inline-flex min-h-11 items-center font-semibold text-accent">Dashboard</Link>
    </div>
    <header>
      <p className="text-sm font-semibold text-accent">Website Content Management</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Handover photos</h1>
      <p className="mt-2 text-sm text-text-muted">Share customer and car handover moments only after you have permission to publish identifiable customer photos.</p>
    </header>

    <HandoverSectionToggle enabled={sectionEnabled} />
    <HandoverForm />

    <section aria-labelledby="handover-list-heading" className="space-y-4">
      <div><h2 id="handover-list-heading" className="text-xl font-bold">Handover entries</h2><p className="mt-1 text-sm text-text-muted">{entries.length} total · ordered by display order.</p></div>
      {entries.length === 0 ? <div className="rounded-2xl border border-border bg-bg p-5 text-sm text-text-muted">No handover entries have been added yet.</div> : entries.map((handover) => <article key={handover.id} className="space-y-3 rounded-2xl border border-border bg-bg p-3 sm:p-4">
        <HandoverForm handover={handover} />
        <div className="flex justify-end border-t border-border pt-3"><DeleteHandoverForm handoverId={handover.id} /></div>
      </article>)}
    </section>
  </div>;
}
