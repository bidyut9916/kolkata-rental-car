import Link from "next/link";
import { asc } from "drizzle-orm";
import { headers } from "next/headers";
import { DeleteSpotForm, SpotForm, SpotsSectionToggle } from "@/components/admin/spot-forms";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { siteSettings, spots } from "@/lib/db/app-schema";

export default async function AdminSpotsPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const [entries, settings] = await Promise.all([
    db.select().from(spots).orderBy(asc(spots.sortOrder), asc(spots.name)),
    db.select({ key: siteSettings.key, value: siteSettings.valueJson }).from(siteSettings),
  ]);
  const sectionSetting = settings.find((setting) => setting.key === "spots_enabled")?.value;
  const sectionEnabled = typeof sectionSetting === "boolean" ? sectionSetting : true;

  return <div className="mx-auto w-full max-w-6xl space-y-6">
    <div className="flex flex-wrap gap-3">
      <Link href="/admin/content/reviews" className="inline-flex min-h-11 items-center font-semibold text-accent">Manage reviews</Link>
      <Link href="/admin/content/handovers" className="inline-flex min-h-11 items-center font-semibold text-accent">Manage handover photos</Link>
      <Link href="/admin" className="inline-flex min-h-11 items-center font-semibold text-accent">Dashboard</Link>
    </div>
    <header>
      <p className="text-sm font-semibold text-accent">Website Content Management</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Famous spots in Kolkata</h1>
      <p className="mt-2 text-sm text-text-muted">Manage destination cards with route details, distances, and Google Maps links.</p>
    </header>

    <SpotsSectionToggle enabled={sectionEnabled} />
    <SpotForm />

    <section aria-labelledby="spot-list-heading" className="space-y-4">
      <div><h2 id="spot-list-heading" className="text-xl font-bold">Famous spots</h2><p className="mt-1 text-sm text-text-muted">{entries.length} total · ordered by display order.</p></div>
      {entries.length === 0 ? <div className="rounded-2xl border border-border bg-bg p-5 text-sm text-text-muted">No famous spots have been added yet.</div> : entries.map((spot) => <article key={spot.id} className="space-y-3 rounded-2xl border border-border bg-bg p-3 sm:p-4">
        <SpotForm spot={spot} />
        <div className="flex justify-end border-t border-border pt-3"><DeleteSpotForm spotId={spot.id} /></div>
      </article>)}
    </section>
  </div>;
}
