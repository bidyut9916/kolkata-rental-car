import Link from "next/link";
import { asc } from "drizzle-orm";
import { headers } from "next/headers";
import { PricingSettingsForm } from "@/components/admin/pricing-settings-form";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { cars, locations, pricingSettings } from "@/lib/db/app-schema";

export default async function AdminPricingPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);

  const [[storedSettings], allCars, allLocations] = await Promise.all([
    db.select().from(pricingSettings).limit(1),
    db.select({ id: cars.id, name: cars.name, dailyRate: cars.dailyRate, isActive: cars.isActive, isArchived: cars.isArchived })
      .from(cars).orderBy(asc(cars.displayOrder), asc(cars.name)),
    db.select({ id: locations.id, name: locations.name, charge: locations.charge, isFree: locations.isFree, isActive: locations.isActive })
      .from(locations).orderBy(asc(locations.sortOrder), asc(locations.name)),
  ]);

  const rules = storedSettings?.cancellationRulesJson;
  const settings = {
    extraHourRate: storedSettings?.extraHourRate ?? 0,
    extraHourCapRule: storedSettings?.extraHourCapRule === "uncapped" ? "uncapped" as const : "daily_rate" as const,
    minRentalHours: storedSettings?.minRentalHours ?? 24,
    bufferHours: storedSettings?.bufferHours ?? 0,
    additionalDriverFee: storedSettings?.additionalDriverFee ?? 0,
    additionalDriverEnabled: storedSettings?.additionalDriverEnabled ?? false,
    cancellationRulesJson: rules && typeof rules === "object" && !Array.isArray(rules) ? rules as Record<string, unknown> : {},
  };

  return <div className="mx-auto max-w-7xl space-y-6">
    <header>
      <p className="text-sm font-semibold text-accent">Pricing, Add-ons & Terms</p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="mt-1 text-3xl font-bold tracking-tight">Pricing settings</h1><p className="mt-2 text-sm text-text-muted">Manage rental rules and charges used by server-side quotes and booking submissions.</p></div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/pricing/addons" className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Manage add-ons</Link>
          <Link href="/admin/pricing/terms" className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Edit booking terms</Link>
        </div>
      </div>
    </header>

    <PricingSettingsForm settings={settings} />

    <section aria-labelledby="car-pricing-heading" className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 id="car-pricing-heading" className="text-xl font-bold">Daily rates by car</h2><p className="mt-1 text-sm text-text-muted">Each daily rate is edited in that car’s details.</p></div>
        <Link href="/admin/cars" className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Manage cars</Link>
      </div>
      {allCars.length === 0 ? <p className="mt-4 text-sm text-text-muted">No cars have been added.</p> : <ul className="mt-3 divide-y divide-border">
        {allCars.map((car) => <li key={car.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <span><span className="font-medium">{car.name}</span><span className="ml-2 text-xs text-text-muted">{car.isArchived ? "Archived" : car.isActive ? "Active" : "Inactive"}</span></span>
          <span className="flex items-center gap-3"><span className="font-semibold">INR {car.dailyRate.toLocaleString("en-IN")} / day</span><Link href={`/admin/cars/${car.id}/edit`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline">Edit rate</Link></span>
        </li>)}
      </ul>}
    </section>

    <section aria-labelledby="location-charges-heading" className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 id="location-charges-heading" className="text-xl font-bold">Pickup and return charges</h2><p className="mt-1 text-sm text-text-muted">Charges are managed per location.</p></div>
        <Link href="/admin/locations" className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Manage locations</Link>
      </div>
      {allLocations.length === 0 ? <p className="mt-4 text-sm text-text-muted">No pickup locations have been added.</p> : <ul className="mt-3 divide-y divide-border">
        {allLocations.map((location) => <li key={location.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <span><span className="font-medium">{location.name}</span><span className="ml-2 text-xs text-text-muted">{location.isActive ? "Active" : "Inactive"}</span></span>
          <span className="flex items-center gap-3"><span className="font-semibold">{location.isFree ? "Free" : `INR ${location.charge.toLocaleString("en-IN")}`}</span><Link href={`/admin/locations/${location.id}/edit`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline">Edit charge</Link></span>
        </li>)}
      </ul>}
    </section>
  </div>;
}
