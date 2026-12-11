import Link from "next/link";
import { asc } from "drizzle-orm";
import { headers } from "next/headers";
import { AddonForm } from "@/components/admin/addon-form";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { addons } from "@/lib/db/app-schema";

export default async function AdminAddonsPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const rows = await db.select({
    id: addons.id,
    name: addons.name,
    description: addons.description,
    price: addons.price,
    isEnabled: addons.isEnabled,
  }).from(addons).orderBy(asc(addons.sortOrder), asc(addons.name));

  return <div className="mx-auto max-w-5xl space-y-6">
    <div><Link href="/admin/pricing" className="inline-flex min-h-11 items-center font-semibold text-accent">← Pricing settings</Link></div>
    <header>
      <p className="text-sm font-semibold text-accent">Pricing, Add-ons & Terms</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Add-on management</h1>
      <p className="mt-2 text-sm text-text-muted">Set customer-facing prices and descriptions, or disable an add-on to hide it from new bookings. Existing bookings keep their stored price snapshots.</p>
    </header>

    {rows.length === 0 ? <section className="rounded-2xl border border-border bg-bg p-5"><p className="font-semibold">No add-ons are configured.</p><p className="mt-1 text-sm text-text-muted">There are no add-ons to manage yet.</p></section> : <section aria-label="Booking add-ons" className="space-y-4">
      {rows.map((addon) => <AddonForm key={addon.id} addon={{ ...addon, isEnabled: addon.isEnabled ?? false }} />)}
    </section>}
  </div>;
}
