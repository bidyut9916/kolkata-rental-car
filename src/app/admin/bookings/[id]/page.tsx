import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { bookings, cars, locations } from "@/lib/db/app-schema";

export const dynamic = "force-dynamic";

function formatDateTime(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

export default async function AdminBookingCalendarDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [booking] = await db.select({
    bookingRef: bookings.bookingRef,
    startAt: bookings.startAt,
    endAt: bookings.endAt,
    totalAmount: bookings.totalAmount,
    status: bookings.status,
    carName: cars.name,
    pickupName: locations.name,
  }).from(bookings)
    .innerJoin(cars, eq(bookings.carId, cars.id))
    .innerJoin(locations, eq(bookings.pickupLocationId, locations.id))
    .where(eq(bookings.id, id)).limit(1);

  if (!booking) notFound();

  return <div className="mx-auto max-w-4xl space-y-6">
    <Link href="/admin" className="inline-flex min-h-11 items-center font-semibold text-accent">Back to dashboard</Link>
    <header>
      <p className="text-sm font-semibold text-accent">Booking details</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">{booking.bookingRef}</h1>
      <p className="mt-2 text-sm text-text-muted">Status: {booking.status.replaceAll("_", " ")}</p>
    </header>
    <section aria-label="Booking summary" className="grid gap-4 sm:grid-cols-2">
      <div className="rounded-2xl border border-border bg-bg p-5"><h2 className="text-sm font-semibold text-text-muted">Car</h2><p className="mt-2 font-semibold">{booking.carName}</p></div>
      <div className="rounded-2xl border border-border bg-bg p-5"><h2 className="text-sm font-semibold text-text-muted">Pick-up location</h2><p className="mt-2 font-semibold">{booking.pickupName}</p></div>
      <div className="rounded-2xl border border-border bg-bg p-5"><h2 className="text-sm font-semibold text-text-muted">Pick-up</h2><p className="mt-2 font-semibold">{formatDateTime(booking.startAt)}</p></div>
      <div className="rounded-2xl border border-border bg-bg p-5"><h2 className="text-sm font-semibold text-text-muted">Return</h2><p className="mt-2 font-semibold">{formatDateTime(booking.endAt)}</p></div>
      <div className="rounded-2xl border border-border bg-bg p-5"><h2 className="text-sm font-semibold text-text-muted">Total</h2><p className="mt-2 font-semibold">₹{booking.totalAmount.toLocaleString("en-IN")}</p></div>
    </section>
  </div>;
}
