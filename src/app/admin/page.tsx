import Link from "next/link";
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { CalendarDays, CarFront, ChevronLeft, ChevronRight, ClipboardList, KeyRound, Timer } from "lucide-react";
import { z } from "zod";
import { StorageMetricsSummary } from "@/components/admin/storage-metrics-summary";
import { db } from "@/lib/db/client";
import { bookingStops, bookings, cars, customers, locations, pricingSettings, serviceBlocks, storageSnapshots } from "@/lib/db/app-schema";
import { checkCarAvailability } from "@/lib/availability";
import { env } from "@/lib/env";

type AdminDashboardProps = {
  searchParams: Promise<{ month?: string | string[]; carId?: string | string[] }>;
};

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const blockingBookingStatuses = ["pending", "awaiting_verification", "awaiting_payment", "confirmed", "vehicle_handed_over", "ongoing"] as const;

function formatDateTime(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

function bookingStatusLabel(status: string) {
  return status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function monthParts(value: string) {
  const [year, month] = value.split("-").map(Number);
  return { year: year!, monthIndex: month! - 1 };
}

function monthKey(timestamp: number) {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).formatToParts(timestamp);
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

function localDayStart(year: number, monthIndex: number, day: number) {
  return Date.UTC(year, monthIndex, day) - 330 * 60 * 1000;
}

function shiftMonth(value: string, offset: number) {
  const { year, monthIndex } = monthParts(value);
  const shifted = new Date(Date.UTC(year, monthIndex + offset, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

function bookingIsActive(booking: { status: string; holdExpiresAt: number | null }, now: number) {
  if (!blockingBookingStatuses.includes(booking.status as (typeof blockingBookingStatuses)[number])) return false;
  const heldStatus = booking.status === "pending" || booking.status === "awaiting_verification" || booking.status === "awaiting_payment";
  return !heldStatus || booking.holdExpiresAt == null || booking.holdExpiresAt > now;
}

export default async function AdminHomePage({ searchParams }: AdminDashboardProps) {
  const [bookingSnapshot] = await db.select({ total: count(), now: sql<number>`(unixepoch('now') * 1000)` }).from(bookings);
  const now = bookingSnapshot?.now ?? 0;
  const params = await searchParams;
  const currentMonth = monthKey(now);
  const month = typeof params.month === "string" && monthSchema.safeParse(params.month).success ? params.month : currentMonth;
  const { year, monthIndex } = monthParts(month);
  const dayCount = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const monthStart = localDayStart(year, monthIndex, 1);
  const monthEnd = localDayStart(year, monthIndex + 1, 1);
  const [
    rentedCars,
    upcomingBookings,
    activeCars,
    activeBookings,
    activeServiceBlocks,
    activeBookingStops,
    [settings],
    allCars,
    calendarBookings,
    calendarServiceBlocks,
    upcomingPickups,
    upcomingReturns,
    recentBookings,
  ] = await Promise.all([
    db.select({ id: bookings.id }).from(bookings).where(and(
      inArray(bookings.status, ["vehicle_handed_over", "ongoing"]),
      lte(bookings.startAt, now),
      gt(bookings.endAt, now),
    )),
    db.select({ id: bookings.id }).from(bookings).where(and(
      gte(bookings.startAt, now),
      inArray(bookings.status, ["pending", "awaiting_verification", "awaiting_payment", "confirmed"]),
      or(isNull(bookings.holdExpiresAt), gt(bookings.holdExpiresAt, now)),
    )),
    db.select({ id: cars.id, name: cars.name, isActive: cars.isActive, isArchived: cars.isArchived }).from(cars).orderBy(cars.name),
    db.select({ startAt: bookings.startAt, endAt: bookings.endAt, status: bookings.status, holdExpiresAt: bookings.holdExpiresAt })
      .from(bookings).where(inArray(bookings.status, ["pending", "awaiting_verification", "awaiting_payment", "confirmed", "vehicle_handed_over", "ongoing"])),
    db.select({ startAt: serviceBlocks.startAt, endAt: serviceBlocks.endAt, status: serviceBlocks.status, endedEarlyAt: serviceBlocks.endedEarlyAt, carId: serviceBlocks.carId })
      .from(serviceBlocks).where(inArray(serviceBlocks.status, ["scheduled", "active"])),
    db.select({ startAt: bookingStops.startAt, endAt: bookingStops.endAt, isActive: bookingStops.isActive })
      .from(bookingStops).where(eq(bookingStops.isActive, true)),
    db.select({ bufferHours: pricingSettings.bufferHours }).from(pricingSettings).limit(1),
    db.select({ id: cars.id, name: cars.name }).from(cars).orderBy(cars.name),
    db.select({
      id: bookings.id,
      bookingRef: bookings.bookingRef,
      carId: bookings.carId,
      startAt: bookings.startAt,
      endAt: bookings.endAt,
      status: bookings.status,
      holdExpiresAt: bookings.holdExpiresAt,
    }).from(bookings).where(and(
      lt(bookings.startAt, monthEnd),
      gt(bookings.endAt, monthStart),
      inArray(bookings.status, [...blockingBookingStatuses]),
    )),
    db.select({ carId: serviceBlocks.carId, startAt: serviceBlocks.startAt, endAt: serviceBlocks.endAt, endedEarlyAt: serviceBlocks.endedEarlyAt })
      .from(serviceBlocks).where(and(
        inArray(serviceBlocks.status, ["scheduled", "active"]),
        lt(serviceBlocks.startAt, monthEnd),
        gt(serviceBlocks.endAt, monthStart),
      )),
    db.select({
      id: bookings.id,
      bookingRef: bookings.bookingRef,
      startAt: bookings.startAt,
      status: bookings.status,
      customerName: customers.name,
      carName: cars.name,
      pickupName: locations.name,
    }).from(bookings)
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .innerJoin(cars, eq(bookings.carId, cars.id))
      .innerJoin(locations, eq(bookings.pickupLocationId, locations.id))
      .where(and(
        gte(bookings.startAt, now),
        inArray(bookings.status, ["pending", "awaiting_verification", "awaiting_payment", "confirmed"]),
        or(eq(bookings.status, "confirmed"), isNull(bookings.holdExpiresAt), gt(bookings.holdExpiresAt, now)),
      )).orderBy(asc(bookings.startAt)).limit(6),
    db.select({
      id: bookings.id,
      bookingRef: bookings.bookingRef,
      endAt: bookings.endAt,
      status: bookings.status,
      customerName: customers.name,
      carName: cars.name,
      pickupName: locations.name,
    }).from(bookings)
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .innerJoin(cars, eq(bookings.carId, cars.id))
      .innerJoin(locations, eq(bookings.pickupLocationId, locations.id))
      .where(and(
        gte(bookings.endAt, now),
        inArray(bookings.status, ["confirmed", "vehicle_handed_over", "ongoing"]),
      )).orderBy(asc(bookings.endAt)).limit(6),
    db.select({
      id: bookings.id,
      bookingRef: bookings.bookingRef,
      createdAt: bookings.createdAt,
      startAt: bookings.startAt,
      status: bookings.status,
      customerName: customers.name,
      carName: cars.name,
    }).from(bookings)
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .innerJoin(cars, eq(bookings.carId, cars.id))
      .orderBy(desc(bookings.createdAt)).limit(6),
  ]);

  const storageSnapshotsByService = await Promise.all((["r2", "d1", "blob"] as const).map(async (service) => {
    const [snapshot] = await db.select({
      service: storageSnapshots.service,
      usedBytes: storageSnapshots.usedBytes,
      limitBytes: storageSnapshots.limitBytes,
      objectCount: storageSnapshots.objectCount,
      checkedAt: storageSnapshots.checkedAt,
    }).from(storageSnapshots).where(eq(storageSnapshots.service, service))
      .orderBy(desc(storageSnapshots.checkedAt)).limit(1);
    return snapshot ?? null;
  }));
  const dashboardStorageSnapshots = storageSnapshotsByService.filter((snapshot) => snapshot !== null);

  const requestedCarId = typeof params.carId === "string" ? params.carId : "all";
  const selectedCarId = requestedCarId === "all" || allCars.some((car) => car.id === requestedCarId) ? requestedCarId : "all";
  const shownCarIds = new Set(selectedCarId === "all" ? allCars.map((car) => car.id) : [selectedCarId]);
  const monthBookings = calendarBookings.filter((booking) => shownCarIds.has(booking.carId) && bookingIsActive(booking, now));
  const monthServiceBlocks = calendarServiceBlocks.filter((block) => shownCarIds.has(block.carId));
  const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" })
    .format(Date.UTC(year, monthIndex, 1, 12));
  const calendarDays = Array.from({ length: dayCount }, (_, index) => {
    const day = index + 1;
    const key = `${month}-${String(day).padStart(2, "0")}`;
    const dayStart = localDayStart(year, monthIndex, day);
    const dayEnd = dayStart + 24 * 60 * 60 * 1000;
    return {
      day,
      key,
      bookings: monthBookings.filter((booking) => booking.startAt < dayEnd && booking.endAt > dayStart),
      serviceBlocked: monthServiceBlocks.some((block) => {
        const blockEnd = block.endedEarlyAt == null ? block.endAt : Math.min(block.endAt, block.endedEarlyAt);
        return block.startAt < dayEnd && blockEnd > dayStart;
      }),
    };
  });

  const bufferHours = settings?.bufferHours ?? 0;
  const availableCars = activeCars.filter((car) => checkCarAvailability({
    requested: { startAt: now, endAt: now + 1 },
    now,
    car: { isActive: car.isActive, isArchived: car.isArchived },
    bufferHours,
    bookings: activeBookings.map((booking) => ({ ...booking, holdExpiresAt: booking.holdExpiresAt ?? null })),
    serviceBlocks: activeServiceBlocks.map((block) => ({ ...block, endedEarlyAt: block.endedEarlyAt ?? null })),
    bookingStops: activeBookingStops,
  }).isAvailable).length;

  const stats = [
    { label: "Total bookings", value: bookingSnapshot?.total ?? 0, description: "All booking records", Icon: ClipboardList },
    { label: "Available cars", value: availableCars, description: "Bookable right now", Icon: CarFront },
    { label: "Currently rented", value: rentedCars.length, description: "Active handovers in progress", Icon: KeyRound },
    { label: "Upcoming bookings", value: upcomingBookings.length, description: "Future bookings not yet completed", Icon: Timer },
  ];
  const previousMonth = shiftMonth(month, -1);
  const nextMonth = shiftMonth(month, 1);
  const calendarLink = (nextMonthValue: string) => `/admin?${new URLSearchParams({ month: nextMonthValue, carId: selectedCarId }).toString()}`;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <p className="text-sm font-semibold text-accent">Overview</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="mt-2 text-sm text-text-muted">Live booking and fleet counts, updated when this page loads.</p>
      </header>

      <section aria-label="Dashboard statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, description, Icon }) => (
          <article key={label} className="rounded-2xl border border-border bg-bg p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-medium text-text-muted">{label}</h2>
                <p className="mt-3 text-3xl font-bold tabular-nums" aria-label={`${label}: ${value}`}>{value.toLocaleString("en-IN")}</p>
                <p className="mt-2 text-sm text-text-muted">{description}</p>
              </div>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-bg-alt text-accent">
                <Icon size={21} aria-hidden="true" />
              </span>
            </div>
          </article>
        ))}
      </section>

      <StorageMetricsSummary snapshots={dashboardStorageSnapshots} warningPercent={env.STORAGE_WARN_PERCENT} compact />

      <section aria-labelledby="booking-calendar-title" className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-accent"><CalendarDays size={19} aria-hidden="true" /><p className="text-sm font-semibold">Fleet calendar</p></div>
            <h2 id="booking-calendar-title" className="mt-1 text-2xl font-bold">{monthLabel}</h2>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <form action="/admin" method="get" className="flex items-end gap-2">
              <input type="hidden" name="month" value={month} />
              <label className="min-w-0 flex-1 text-sm font-medium">Filter by car
                <select name="carId" defaultValue={selectedCarId} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-text sm:w-56">
                  <option value="all">All cars</option>
                  {allCars.map((car) => <option key={car.id} value={car.id}>{car.name}</option>)}
                </select>
              </label>
              <button type="submit" className="min-h-11 rounded-xl bg-btn px-4 text-sm font-semibold text-btn-text">Apply</button>
            </form>
            <nav aria-label="Calendar month" className="flex gap-2">
              <Link href={calendarLink(previousMonth)} aria-label="Previous month" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border hover:bg-bg-alt"><ChevronLeft size={19} aria-hidden="true" /></Link>
              <Link href={calendarLink(nextMonth)} aria-label="Next month" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border hover:bg-bg-alt"><ChevronRight size={19} aria-hidden="true" /></Link>
            </nav>
          </div>
        </div>

        <div aria-label="Calendar legend" className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-text-muted">
          <span><span className="mr-1.5 inline-block size-2 rounded-full bg-border" aria-hidden="true" />Available</span>
          <span><span className="mr-1.5 inline-block size-2 rounded-full bg-accent" aria-hidden="true" />Booked</span>
          <span><span className="mr-1.5 inline-block size-2 rounded-full border border-text-muted" aria-hidden="true" />Service-blocked</span>
        </div>

        <div className="mt-3 grid grid-cols-7 border-l border-t border-border" role="grid" aria-label={`${monthLabel} booking calendar`}>
          {Array.from({ length: 7 }, (_, index) => {
            const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }).format(Date.UTC(2024, 0, 7 + index));
            return <div key={weekday} role="columnheader" className="border-b border-r border-border bg-bg-alt p-2 text-center text-[11px] font-semibold text-text-muted sm:p-3 sm:text-sm">{weekday}</div>;
          })}
          {Array.from({ length: firstWeekday }, (_, index) => <div key={`blank-${index}`} aria-hidden="true" className="min-h-24 border-b border-r border-border bg-bg-alt/50 sm:min-h-28" />)}
          {calendarDays.map(({ day, key, bookings: dayBookings, serviceBlocked }) => {
            const isBooked = dayBookings.length > 0;
            const statusLabel = isBooked ? "Booked" : serviceBlocked ? "Service-blocked" : "Available";
            return <div key={key} role="gridcell" aria-label={`${key}: ${statusLabel}`} className="min-h-24 border-b border-r border-border p-1.5 sm:min-h-28 sm:p-2">
              <span className="text-xs font-semibold sm:text-sm">{day}</span>
              <p className={`mt-1 text-[10px] font-semibold sm:text-xs ${isBooked ? "text-accent" : "text-text-muted"}`}>{statusLabel}</p>
              <ul className="mt-1 space-y-1">
                {dayBookings.slice(0, 2).map((booking) => <li key={booking.id}>
                  <Link href={`/admin/bookings/${booking.id}`} className="block truncate rounded-md bg-bg-alt px-1 py-1 text-[10px] font-medium text-text hover:text-accent focus-visible:outline-accent sm:px-1.5 sm:text-xs" title={`Open booking ${booking.bookingRef}`}>
                    {booking.bookingRef}
                  </Link>
                </li>)}
                {dayBookings.length > 2 && <li className="text-[10px] text-text-muted">+{dayBookings.length - 2} more</li>}
              </ul>
              {serviceBlocked && isBooked && <p className="mt-1 text-[10px] text-text-muted sm:text-xs">Service also scheduled</p>}
            </div>;
          })}
        </div>
      </section>

      <section aria-label="Booking activity" className="grid gap-4 xl:grid-cols-2">
        <DashboardBookingList title="Upcoming pickups" emptyMessage="No upcoming pickups." items={upcomingPickups.map((booking) => ({
          id: booking.id,
          bookingRef: booking.bookingRef,
          when: booking.startAt,
          customerName: booking.customerName,
          carName: booking.carName,
          place: booking.pickupName,
          status: booking.status,
          timeLabel: "Pick-up",
        }))} />
        <DashboardBookingList title="Upcoming returns" emptyMessage="No upcoming returns." items={upcomingReturns.map((booking) => ({
          id: booking.id,
          bookingRef: booking.bookingRef,
          when: booking.endAt,
          customerName: booking.customerName,
          carName: booking.carName,
          place: booking.pickupName,
          status: booking.status,
          timeLabel: "Return",
        }))} />
      </section>

      <section aria-labelledby="recent-bookings-title" className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-sm font-semibold text-accent">Latest activity</p><h2 id="recent-bookings-title" className="mt-1 text-xl font-bold">Recently received bookings</h2></div>
        </div>
        {recentBookings.length === 0 ? <p className="mt-4 rounded-xl bg-bg-alt p-4 text-sm text-text-muted">No bookings have been received yet.</p> : <ul className="mt-4 divide-y divide-border">
          {recentBookings.map((booking) => <li key={booking.id}>
            <Link href={`/admin/bookings/${booking.id}`} className="flex min-h-16 flex-col justify-center gap-1 py-3 hover:text-accent sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="min-w-0"><span className="font-semibold">{booking.bookingRef}</span><span className="text-text-muted"> · {booking.customerName} · {booking.carName}</span></span>
              <span className="shrink-0 text-sm text-text-muted">{booking.createdAt ? formatDateTime(booking.createdAt) : "Received date unavailable"} · {bookingStatusLabel(booking.status)}</span>
            </Link>
          </li>)}
        </ul>}
      </section>
    </div>
  );
}

function DashboardBookingList({
  title,
  emptyMessage,
  items,
}: {
  title: string;
  emptyMessage: string;
  items: Array<{
    id: string;
    bookingRef: string;
    when: number;
    customerName: string;
    carName: string;
    place: string;
    status: string;
    timeLabel: "Pick-up" | "Return";
  }>;
}) {
  return <div className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
    <h2 className="text-xl font-bold">{title}</h2>
    {items.length === 0 ? <p className="mt-4 rounded-xl bg-bg-alt p-4 text-sm text-text-muted">{emptyMessage}</p> : <ul className="mt-3 divide-y divide-border">
      {items.map((item) => <li key={item.id}>
        <Link href={`/admin/bookings/${item.id}`} className="block py-3 hover:text-accent">
          <span className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{item.bookingRef}</span><span className="text-sm text-text-muted">{bookingStatusLabel(item.status)}</span></span>
          <span className="mt-1 block text-sm">{item.customerName} · {item.carName}</span>
          <span className="mt-1 block text-sm text-text-muted">{item.timeLabel}: {formatDateTime(item.when)} · {item.place}</span>
        </Link>
      </li>)}
    </ul>}
  </div>;
}
