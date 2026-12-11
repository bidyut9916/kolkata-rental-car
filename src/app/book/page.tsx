import type { Metadata } from "next";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { BookingWizardShell } from "@/components/public/booking-wizard-shell";
import { db } from "@/lib/db/client";
import { addons, bookingStops, cars, locations, pricingSettings, termsVersions } from "@/lib/db/schema";

export const metadata: Metadata = {
  title: "Book a car",
  robots: { index: false, follow: false },
};

const idSchema = z.string().uuid();
const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstString(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

function kolkataToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function kolkataTomorrow() {
  const [year, month, day] = kolkataToday().split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + 1)).toISOString().slice(0, 10);
}

export default async function BookPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const requestedCarId = idSchema.safeParse(firstString(params.carId));
  const requestedLocationId = idSchema.safeParse(firstString(params.locationId));
  const requestedPickupDate = dateOnlySchema.safeParse(firstString(params.pickupDate));
  const requestedDropDate = dateOnlySchema.safeParse(firstString(params.dropDate));
  const today = kolkataToday();
  const pickupDate = requestedPickupDate.success && requestedPickupDate.data > today
    ? requestedPickupDate.data
    : "";
  const dropDate = requestedDropDate.success && requestedDropDate.data > today &&
    (!pickupDate || requestedDropDate.data > pickupDate)
    ? requestedDropDate.data
    : "";

  const [availableCars, availableLocations, pricing, currentTerms, activeStops] = await Promise.all([
    db.select({ id: cars.id, name: cars.name, dailyRate: cars.dailyRate }).from(cars)
      .where(and(eq(cars.isActive, true), eq(cars.isArchived, false)))
      .orderBy(asc(cars.displayOrder), asc(cars.name)),
    db.select({ id: locations.id, name: locations.name, charge: locations.charge, isFree: locations.isFree }).from(locations)
      .where(eq(locations.isActive, true))
      .orderBy(asc(locations.sortOrder), asc(locations.name)),
    db.select({ minRentalHours: pricingSettings.minRentalHours }).from(pricingSettings).limit(1).then((rows) => rows[0]),
    db.select({ id: termsVersions.id, versionNo: termsVersions.versionNo, content: termsVersions.contentJson })
      .from(termsVersions).where(eq(termsVersions.isCurrent, true)).limit(1).then((rows) => rows[0] ?? null),
    db.select({ startAt: bookingStops.startAt, endAt: bookingStops.endAt, reason: bookingStops.reason })
      .from(bookingStops).where(eq(bookingStops.isActive, true)),
  ]);
  const now = new Date().getTime();
  const bookingStopNotice = activeStops.find((stop) => now >= stop.startAt && now < stop.endAt) ?? null;
  const availableAddons = await db.select({ id: addons.id, name: addons.name, description: addons.description, price: addons.price })
    .from(addons).where(eq(addons.isEnabled, true)).orderBy(asc(addons.sortOrder), asc(addons.name));

  const selectedCar = requestedCarId.success
    ? availableCars.find((car) => car.id === requestedCarId.data)
    : undefined;
  const selectedLocation = requestedLocationId.success
    ? availableLocations.find((location) => location.id === requestedLocationId.data)
    : undefined;

  return (
    <BookingWizardShell
      initialTrip={{
        carId: selectedCar?.id ?? "",
        carName: selectedCar?.name ?? "",
        locationId: selectedLocation?.id ?? "",
        locationName: selectedLocation?.name ?? "",
        pickupDate,
        dropDate,
      }}
      cars={availableCars}
      locations={availableLocations}
      addons={availableAddons}
      currentTerms={currentTerms}
      bookingStopNotice={bookingStopNotice}
      minRentalHours={pricing?.minRentalHours ?? 24}
      minDate={kolkataTomorrow()}
    />
  );
}
