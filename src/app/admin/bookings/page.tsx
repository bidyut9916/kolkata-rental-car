import Link from "next/link";
import { and, asc, count, desc, eq, gte, like, lt, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { bookings, cars, customers, locations } from "@/lib/db/app-schema";

const bookingStatuses = [
  "pending",
  "awaiting_verification",
  "awaiting_payment",
  "confirmed",
  "vehicle_handed_over",
  "ongoing",
  "returned",
  "completed",
  "cancelled",
  "rejected",
] as const;
const paymentStatuses = ["unpaid", "partial", "paid", "refunded"] as const;
const PAGE_SIZE = 20;

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const querySchema = z.object({
  q: z.string().trim().max(80).default(""),
  carId: z.string().max(64).default(""),
  from: z.string().refine((value) => value === "" || validDate(value)).default(""),
  to: z.string().refine((value) => value === "" || validDate(value)).default(""),
  payment: z.enum(["all", ...paymentStatuses]).default("all"),
  status: z.enum(["all", ...bookingStatuses]).default("all"),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
}).refine((value) => !value.from || !value.to || value.from <= value.to, {
  path: ["to"],
  message: "Return date must be on or after the start date.",
});

type Query = z.infer<typeof querySchema>;

function dayStartInKolkata(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year!, month! - 1, day!) - 330 * 60 * 1000;
}

function formatDateTime(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

function titleCase(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function buildPageHref(query: Query, page: number) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.carId) params.set("carId", query.carId);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.payment !== "all") params.set("payment", query.payment);
  if (query.status !== "all") params.set("status", query.status);
  params.set("page", String(page));
  return `/admin/bookings?${params.toString()}`;
}

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const parsed = querySchema.safeParse({
    q: params.q,
    carId: params.carId,
    from: params.from,
    to: params.to,
    payment: params.payment,
    status: params.status,
    page: params.page,
  });
  const query = parsed.success ? parsed.data : querySchema.parse({});
  const allCars = await db.select({ id: cars.id, name: cars.name }).from(cars).orderBy(asc(cars.name));
  const carId = allCars.some((car) => car.id === query.carId) ? query.carId : "";
  const conditions = [];

  if (query.q) {
    const term = `%${query.q}%`;
    conditions.push(or(
      like(bookings.bookingRef, term),
      like(customers.name, term),
      like(customers.phone, term),
      like(customers.email, term),
      like(cars.name, term),
    )!);
  }
  if (carId) conditions.push(eq(bookings.carId, carId));
  if (query.from) conditions.push(gte(bookings.startAt, dayStartInKolkata(query.from)));
  if (query.to) {
    const [year, month, day] = query.to.split("-").map(Number);
    conditions.push(lt(bookings.startAt, Date.UTC(year!, month! - 1, day! + 1) - 330 * 60 * 1000));
  }
  if (query.payment !== "all") conditions.push(eq(bookings.paymentStatus, query.payment));
  if (query.status !== "all") conditions.push(eq(bookings.status, query.status));
  const where = conditions.length ? and(...conditions) : undefined;

  const [totalResult] = await db.select({ total: count() }).from(bookings)
    .innerJoin(customers, eq(bookings.customerId, customers.id))
    .innerJoin(cars, eq(bookings.carId, cars.id))
    .where(where);
  const total = totalResult?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activePage = Math.min(query.page, totalPages);
  const rows = await db.select({
    id: bookings.id,
    bookingRef: bookings.bookingRef,
    customerName: customers.name,
    carName: cars.name,
    pickupName: locations.name,
    startAt: bookings.startAt,
    endAt: bookings.endAt,
    fullDays: bookings.fullDays,
    extraHours: bookings.extraHours,
    totalAmount: bookings.totalAmount,
    paymentStatus: bookings.paymentStatus,
    status: bookings.status,
  }).from(bookings)
    .innerJoin(customers, eq(bookings.customerId, customers.id))
    .innerJoin(cars, eq(bookings.carId, cars.id))
    .innerJoin(locations, eq(bookings.pickupLocationId, locations.id))
    .where(where)
    .orderBy(desc(bookings.createdAt))
    .limit(PAGE_SIZE)
    .offset((activePage - 1) * PAGE_SIZE);

  return <div className="mx-auto max-w-7xl space-y-6">
    <header>
      <p className="text-sm font-semibold text-accent">Admin</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Booking Management</h1>
      <p className="mt-2 text-sm text-text-muted">Search and filter booking records. Pickup and return times are shown in Kolkata time.</p>
    </header>

    <form action="/admin/bookings" method="get" className="grid gap-3 rounded-2xl border border-border bg-bg p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
      <label className="text-sm font-medium xl:col-span-2">Search
        <input name="q" type="search" maxLength={80} defaultValue={query.q} placeholder="Booking, customer, phone, email, car" className="mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3" />
      </label>
      <label className="text-sm font-medium">Car
        <select name="carId" defaultValue={carId} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3">
          <option value="">All cars</option>
          {allCars.map((car) => <option key={car.id} value={car.id}>{car.name}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium">Pickup from
        <input name="from" type="date" defaultValue={query.from} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3" />
      </label>
      <label className="text-sm font-medium">Pickup to
        <input name="to" type="date" defaultValue={query.to} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3" />
      </label>
      <label className="text-sm font-medium">Payment
        <select name="payment" defaultValue={query.payment} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3">
          <option value="all">All payments</option>
          {paymentStatuses.map((status) => <option key={status} value={status}>{titleCase(status)}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium">Booking status
        <select name="status" defaultValue={query.status} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3">
          <option value="all">All statuses</option>
          {bookingStatuses.map((status) => <option key={status} value={status}>{titleCase(status)}</option>)}
        </select>
      </label>
      <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4 xl:col-span-7">
        <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text">Apply filters</button>
        <Link href="/admin/bookings" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Clear</Link>
      </div>
    </form>

    <section aria-label="Booking results" className="overflow-hidden rounded-2xl border border-border bg-bg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
        <p className="text-sm text-text-muted">{total.toLocaleString("en-IN")} booking{total === 1 ? "" : "s"}</p>
        <p className="text-sm text-text-muted">Page {activePage} of {totalPages}</p>
      </div>
      {rows.length === 0 ? <p className="p-6 text-sm text-text-muted">No bookings match these filters.</p> : <>
        <ul className="divide-y divide-border md:hidden">
          {rows.map((booking) => <li key={booking.id} className="p-4">
            <Link href={`/admin/bookings/${booking.id}`} className="block rounded-xl focus-visible:outline-accent">
              <div className="flex flex-wrap items-start justify-between gap-2"><span className="font-bold text-accent">{booking.bookingRef}</span><span className="rounded-full bg-bg-alt px-2.5 py-1 text-xs font-semibold">{titleCase(booking.status)}</span></div>
              <p className="mt-2 font-semibold">{booking.customerName}</p><p className="text-sm text-text-muted">{booking.carName} · {booking.pickupName}</p>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                <div><dt className="text-text-muted">Pick-up</dt><dd className="mt-0.5 font-medium">{formatDateTime(booking.startAt)}</dd></div>
                <div><dt className="text-text-muted">Return</dt><dd className="mt-0.5 font-medium">{formatDateTime(booking.endAt)}</dd></div>
                <div><dt className="text-text-muted">Duration</dt><dd className="mt-0.5 font-medium">{booking.fullDays}d {booking.extraHours}h</dd></div>
                <div><dt className="text-text-muted">Payment</dt><dd className="mt-0.5 font-medium">{titleCase(booking.paymentStatus)}</dd></div>
              </dl>
              <p className="mt-3 font-bold">₹{booking.totalAmount.toLocaleString("en-IN")}</p>
            </Link>
          </li>)}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="bg-bg-alt text-xs uppercase tracking-wide text-text-muted"><tr>
              <th scope="col" className="px-4 py-3">Booking ID</th><th scope="col" className="px-4 py-3">Customer</th><th scope="col" className="px-4 py-3">Car</th><th scope="col" className="px-4 py-3">Pickup</th><th scope="col" className="px-4 py-3">Return</th><th scope="col" className="px-4 py-3">Duration</th><th scope="col" className="px-4 py-3">Total</th><th scope="col" className="px-4 py-3">Payment</th><th scope="col" className="px-4 py-3">Status</th>
            </tr></thead>
            <tbody className="divide-y divide-border">{rows.map((booking) => <tr key={booking.id} className="hover:bg-bg-alt/60">
              <th scope="row" className="px-4 py-3"><Link href={`/admin/bookings/${booking.id}`} className="font-semibold text-accent hover:underline">{booking.bookingRef}</Link></th>
              <td className="px-4 py-3">{booking.customerName}</td><td className="px-4 py-3">{booking.carName}</td>
              <td className="px-4 py-3"><span className="block">{booking.pickupName}</span><span className="text-xs text-text-muted">{formatDateTime(booking.startAt)}</span></td>
              <td className="px-4 py-3">{formatDateTime(booking.endAt)}</td><td className="px-4 py-3">{booking.fullDays}d {booking.extraHours}h</td>
              <td className="px-4 py-3 font-semibold">₹{booking.totalAmount.toLocaleString("en-IN")}</td><td className="px-4 py-3">{titleCase(booking.paymentStatus)}</td><td className="px-4 py-3">{titleCase(booking.status)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
      <nav aria-label="Booking pages" className="flex items-center justify-between border-t border-border px-4 py-3 sm:px-5">
        {activePage > 1 ? <Link href={buildPageHref(query, activePage - 1)} className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Previous</Link> : <span />}
        {activePage < totalPages ? <Link href={buildPageHref(query, activePage + 1)} className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Next</Link> : <span />}
      </nav>
    </section>
  </div>;
}
