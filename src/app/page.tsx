import Image from "next/image";
import { Suspense } from "react";
import { and, asc, eq, gt, inArray, isNull, lt, or } from "drizzle-orm";
import { connection } from "next/server";
import { BookingWidget } from "@/components/public/booking-widget";
import { SiteHeader } from "@/components/public/site-header";
import { db } from "@/lib/db/client";
import { bookings, cars, locations, serviceBlocks } from "@/lib/db/schema";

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

function kolkataDayWindow() {
  const [year, month, day] = kolkataToday().split("-").map(Number);
  const startAt = Date.UTC(year!, month! - 1, day!) - 330 * 60 * 1000;
  return { startAt, endAt: startAt + 24 * 60 * 60 * 1000 };
}

function currentEpoch() {
  return Date.now();
}

export default function Home() {
  return <Suspense fallback={<main className="min-h-screen bg-bg" aria-busy="true"><p className="sr-only">Loading the car rental homepage</p></main>}><HomepageContent /></Suspense>;
}

async function HomepageContent() {
  await connection();
  const now = currentEpoch();
  const today = kolkataDayWindow();
  const [activeLocations, activeCars, activeBookings, activeServiceBlocks] = await Promise.all([
    db.select({ id: locations.id, name: locations.name }).from(locations)
      .where(eq(locations.isActive, true)).orderBy(asc(locations.sortOrder), asc(locations.name)),
    db.select({
      id: cars.id, slug: cars.slug, name: cars.name, brand: cars.brand, model: cars.model,
      mainImageUrl: cars.mainImageUrl, dailyRate: cars.dailyRate, mileageKmpl: cars.mileageKmpl,
      fuelType: cars.fuelType, transmission: cars.transmission, seats: cars.seats, bodyType: cars.bodyType,
    }).from(cars)
      .where(and(eq(cars.isActive, true), eq(cars.isArchived, false))).orderBy(asc(cars.displayOrder), asc(cars.name)),
    db.select({ carId: bookings.carId }).from(bookings).where(and(
      inArray(bookings.status, ["pending", "awaiting_verification", "awaiting_payment", "confirmed", "vehicle_handed_over", "ongoing"]),
      lt(bookings.startAt, today.endAt), gt(bookings.endAt, today.startAt),
    )),
    db.select({ carId: serviceBlocks.carId, endAt: serviceBlocks.endAt }).from(serviceBlocks).where(and(
      inArray(serviceBlocks.status, ["scheduled", "active"]),
      lt(serviceBlocks.startAt, now), gt(serviceBlocks.endAt, now),
      or(isNull(serviceBlocks.endedEarlyAt), gt(serviceBlocks.endedEarlyAt, now)),
    )),
  ]);

  const bookedCarIds = new Set(activeBookings.map(({ carId }) => carId));
  const serviceByCar = new Map<string, { carId: string; endAt: number }>();
  for (const block of activeServiceBlocks) {
    const current = serviceByCar.get(block.carId);
    if (!current || block.endAt > current.endAt) serviceByCar.set(block.carId, block);
  }

  return (
    <main className="min-h-screen bg-bg text-text">
      <SiteHeader />

      <section className="relative" aria-label="Kolkata car rental booking">
        <h1 className="sr-only">Rent a car in Kolkata</h1>
        <Image
          src="/images/Kolkata_-City-of-Joy-Collage.webp"
          alt="Kolkata collage featuring the city's landmarks, food, culture and yellow taxi"
          width={1672}
          height={940}
          priority
          sizes="100vw"
          className="block h-auto w-full"
        />
        <div className="mx-auto w-full max-w-7xl px-4 pb-6 pt-4 sm:px-6 lg:absolute lg:inset-y-0 lg:left-1/2 lg:flex lg:-translate-x-1/2 lg:items-end lg:justify-end lg:px-8 lg:py-5">
          <div className="w-full lg:pointer-events-auto lg:w-[27rem] lg:max-h-full lg:overflow-y-auto">
            <BookingWidget locations={activeLocations} cars={activeCars} minDate={kolkataTomorrow()} />
          </div>
        </div>
      </section>

      <section id="cars" className="mx-auto w-full max-w-7xl scroll-mt-6 px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Our fleet</p><h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Choose a car for your trip</h2></div>
          <p className="max-w-lg text-base leading-7 text-text-muted">Browse the cars available for your Kolkata journey.</p>
        </div>

        {activeCars.length === 0 ? <div className="mt-7 rounded-2xl border border-border bg-bg-alt px-5 py-12 text-center"><p className="text-lg font-semibold">Our cars are being updated.</p><p className="mt-2 text-text-muted">Please check back soon.</p></div> :
          <ul className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
            {activeCars.map((car) => <li key={car.id}>
              <article className="h-full overflow-hidden rounded-2xl border border-border bg-bg transition-shadow hover:shadow-md">
                <div className="relative aspect-[16/10] bg-bg-alt">
                  <Image src={car.mainImageUrl} alt={`${car.brand} ${car.model}`} fill sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, (max-width: 1439px) 33vw, 400px" unoptimized className="object-contain p-4 sm:p-6" />
                </div>
                {(() => {
                  const service = serviceByCar.get(car.id);
                  const availability = service
                    ? { label: `Under service · available after ${Math.max(1, Math.ceil((service.endAt - now) / 86_400_000))} ${Math.max(1, Math.ceil((service.endAt - now) / 86_400_000)) === 1 ? "day" : "days"}`, unavailable: true }
                    : bookedCarIds.has(car.id) ? { label: "Booked today", unavailable: true } : { label: "Available today", unavailable: false };
                  const bookingHref = `/book?carId=${encodeURIComponent(car.id)}`;
                  return <div className="p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">{car.brand}</p><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${availability.unavailable ? "bg-accent/10 text-accent" : "bg-bg-alt text-text"}`}>{availability.label}</span></div>
                    <h3 className="mt-1 text-xl font-bold">{car.name}</h3>
                    <p className="mt-2 text-lg font-bold">₹{car.dailyRate.toLocaleString("en-IN")} <span className="text-sm font-medium text-text-muted">/ day</span></p>
                    <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-border pt-4 text-sm text-text-muted">
                      <li>{car.seats} seats</li><li>{car.transmission}</li><li>{car.fuelType}</li><li>{car.mileageKmpl ? `${car.mileageKmpl} kmpl` : "Mileage varies"}</li>
                    </ul>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full border border-border px-2.5 py-1 text-xs font-semibold">{car.bodyType}</span>
                      <div className="flex gap-2">
                        <a href={`/cars/${encodeURIComponent(car.slug)}`} aria-label={`Details for ${car.name}`} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-3 text-sm font-semibold hover:bg-bg-alt">Details</a>
                        <a href={bookingHref} aria-label={`${availability.unavailable ? "Choose dates for" : "Book"} ${car.name}`} className={`inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold ${availability.unavailable ? "border border-border text-text hover:bg-bg-alt" : "bg-accent text-btn-text hover:opacity-90"}`}>
                          {availability.unavailable ? "Choose dates" : "Book now"}
                        </a>
                      </div>
                    </div>
                  </div>;
                })()}
              </article>
            </li>)}
          </ul>}
      </section>
    </main>
  );
}
