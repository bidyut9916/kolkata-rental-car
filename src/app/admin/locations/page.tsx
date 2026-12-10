import Image from "next/image";
import Link from "next/link";
import { asc, count } from "drizzle-orm";
import { headers } from "next/headers";
import { LocationActions } from "@/components/admin/location-actions";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { bookings, locations } from "@/lib/db/app-schema";

export default async function AdminLocationsPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const [rows, pickupReferences, dropReferences] = await Promise.all([
    db.select().from(locations).orderBy(asc(locations.sortOrder), asc(locations.name)),
    db.select({ id: bookings.pickupLocationId, total: count() }).from(bookings).groupBy(bookings.pickupLocationId),
    db.select({ id: bookings.dropLocationId, total: count() }).from(bookings).groupBy(bookings.dropLocationId),
  ]);
  const referenceCounts = new Map<string, number>();
  for (const reference of [...pickupReferences, ...dropReferences]) {
    referenceCounts.set(reference.id, (referenceCounts.get(reference.id) ?? 0) + reference.total);
  }

  return <div className="mx-auto w-full max-w-7xl space-y-6">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><p className="text-sm font-medium text-text-muted">Pickup locations</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Location Management</h1><p className="mt-2 text-text-muted">Manage pickup addresses, charges, map links and images.</p></div>
      <Link href="/admin/locations/new" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text hover:opacity-90">Add location</Link>
    </div>
    <section aria-label="Pickup locations" className="overflow-hidden rounded-2xl border border-border bg-bg">
      <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5"><h2 className="font-semibold">Pickup locations</h2><p className="text-sm text-text-muted">{rows.length} {rows.length === 1 ? "location" : "locations"}</p></div>
      {rows.length === 0 ? <div className="px-5 py-14 text-center"><p className="text-lg font-semibold">No pickup locations yet</p><p className="mt-1 text-sm text-text-muted">Add a location to define pickup charges and directions.</p><Link href="/admin/locations/new" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-accent">Add your first location</Link></div> : <ul className="divide-y divide-border">{rows.map((location) => <li key={location.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:gap-5 sm:p-5">
        {location.imageUrl ? <Image src={location.imageUrl} alt={`${location.name} pickup location`} width={96} height={72} className="h-18 w-24 shrink-0 rounded-lg border border-border object-cover" unoptimized /> : <div aria-hidden="true" className="h-18 w-24 shrink-0 rounded-lg border border-border bg-bg-alt" />}
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{location.name}</h3><span className="rounded-full border border-border bg-bg-alt px-2.5 py-1 text-xs font-semibold">{location.isActive ? "Active" : "Inactive"}</span></div><p className="mt-1 text-sm text-text-muted">{location.address}</p><p className="mt-1 text-sm font-medium">{location.isFree ? "Free pickup" : `INR ${location.charge.toLocaleString("en-IN")} pickup charge`}</p><p className="mt-1 text-xs text-text-muted">{location.lat !== null && location.lng !== null ? `Coordinates: ${location.lat}, ${location.lng}` : "Coordinates not set"}</p></div>
        <div className="flex flex-col gap-2 md:items-end"><Link href={`/admin/locations/${location.id}/edit`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent">Edit location</Link><LocationActions locationId={location.id} isActive={location.isActive} hasBookings={(referenceCounts.get(location.id) ?? 0) > 0} /></div>
      </li>)}</ul>}
    </section>
  </div>;
}
