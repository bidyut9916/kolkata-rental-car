import Link from "next/link";
import { and, asc, count, desc, inArray, like, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { bookings, customers } from "@/lib/db/app-schema";

const PAGE_SIZE = 20;
const querySchema = z.object({
  q: z.string().trim().max(80).default(""),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});

function pageHref(q: string, page: number) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  params.set("page", String(page));
  return `/admin/customers?${params.toString()}`;
}

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const parsed = querySchema.safeParse({ q: params.q, page: params.page });
  const query = parsed.success ? parsed.data : querySchema.parse({});
  const conditions = [];

  if (query.q) {
    const term = `%${query.q}%`;
    const bookingMatches = await db.select({ customerId: bookings.customerId }).from(bookings).where(or(
      like(bookings.bookingRef, term),
      like(bookings.id, term),
    ));
    const matchedCustomerIds = [...new Set(bookingMatches.map((booking) => booking.customerId))];
    conditions.push(or(
      like(customers.name, term),
      like(customers.phone, term),
      like(customers.email, term),
      ...(matchedCustomerIds.length ? [inArray(customers.id, matchedCustomerIds)] : []),
    )!);
  }
  const where = conditions.length ? and(...conditions) : undefined;
  const [totalResult] = await db.select({ total: count() }).from(customers).where(where);
  const total = totalResult?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activePage = Math.min(query.page, totalPages);
  const rows = await db.select({
    id: customers.id,
    name: customers.name,
    phone: customers.phone,
    email: customers.email,
    createdAt: customers.createdAt,
  }).from(customers).where(where).orderBy(desc(customers.createdAt), asc(customers.name))
    .limit(PAGE_SIZE).offset((activePage - 1) * PAGE_SIZE);
  const ids = rows.map((customer) => customer.id);
  const bookingCounts = ids.length ? await db.select({ customerId: bookings.customerId, total: count() })
    .from(bookings).where(inArray(bookings.customerId, ids)).groupBy(bookings.customerId) : [];
  const countByCustomer = new Map(bookingCounts.map((item) => [item.customerId, item.total]));

  return <div className="mx-auto max-w-7xl space-y-6">
    <header>
      <p className="text-sm font-semibold text-accent">Admin</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Customer Management</h1>
      <p className="mt-2 text-sm text-text-muted">Find customers by name, phone, email, booking reference, or booking ID.</p>
    </header>

    <form action="/admin/customers" method="get" className="flex flex-col gap-3 rounded-2xl border border-border bg-bg p-4 sm:flex-row sm:items-end">
      <label htmlFor="customer-search" className="flex-1 text-sm font-medium">Search customers
        <input id="customer-search" name="q" type="search" maxLength={80} defaultValue={query.q} placeholder="Name, phone, email, booking ID" className="mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3" />
      </label>
      <div className="flex gap-2">
        <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text">Search</button>
        <Link href="/admin/customers" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Clear</Link>
      </div>
    </form>

    <section aria-label="Customer results" className="overflow-hidden rounded-2xl border border-border bg-bg">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <p className="text-sm text-text-muted">{total.toLocaleString("en-IN")} customer{total === 1 ? "" : "s"}</p>
        <p className="text-sm text-text-muted">Page {activePage} of {totalPages}</p>
      </div>
      {rows.length === 0 ? <p className="p-6 text-sm text-text-muted">No customers match this search.</p> : <ul className="divide-y divide-border">
        {rows.map((customer) => <li key={customer.id} className="p-4 sm:px-5">
          <Link href={`/admin/customers/${customer.id}`} className="flex min-h-16 flex-col justify-center gap-2 rounded-xl hover:text-accent focus-visible:outline-accent sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <span className="min-w-0"><span className="block truncate font-semibold">{customer.name}</span><span className="mt-1 block truncate text-sm text-text-muted">{customer.email} · {customer.phone}</span></span>
            <span className="flex shrink-0 items-center gap-3 text-sm text-text-muted"><span>{countByCustomer.get(customer.id) ?? 0} bookings</span><span aria-hidden="true">View profile →</span></span>
          </Link>
        </li>)}
      </ul>}
      <nav aria-label="Customer pages" className="flex items-center justify-between border-t border-border px-4 py-3 sm:px-5">
        {activePage > 1 ? <Link href={pageHref(query.q, activePage - 1)} className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Previous</Link> : <span />}
        {activePage < totalPages ? <Link href={pageHref(query.q, activePage + 1)} className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Next</Link> : <span />}
      </nav>
    </section>
  </div>;
}
