import Image from "next/image";
import Link from "next/link";
import { and, asc, count, like, or, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { cars } from "@/lib/db/app-schema";

const querySchema = z.object({
  q: z.string().trim().max(80).optional().default(""),
  status: z.enum(["all", "active", "inactive", "archived"]).optional().default("all"),
  page: z.coerce.number().int().min(1).max(100_000).optional().default(1),
});

const PAGE_SIZE = 20;
type CarStatus = "Active" | "Inactive" | "Archived";

function carStatus(car: { isActive: boolean; isArchived: boolean }): CarStatus {
  if (car.isArchived) return "Archived";
  return car.isActive ? "Active" : "Inactive";
}

function statusClass(status: CarStatus) {
  if (status === "Active") return "border-border bg-bg-alt text-text";
  if (status === "Archived") return "border-accent/30 bg-accent/5 text-accent";
  return "border-border bg-bg text-text-muted";
}

export default async function AdminCarsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; status?: string | string[]; page?: string | string[] }>;
}) {
  const raw = await searchParams;
  const parsed = querySchema.safeParse({
    q: typeof raw.q === "string" ? raw.q : "",
    status: typeof raw.status === "string" ? raw.status : "all",
    page: typeof raw.page === "string" ? raw.page : "1",
  });
  const filters = parsed.success ? parsed.data : { q: "", status: "all" as const, page: 1 };

  const conditions = [];
  if (filters.q) {
    const term = `%${filters.q.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(or(like(cars.name, term), like(cars.brand, term), like(cars.model, term), like(cars.registrationNo, term))!);
  }
  if (filters.status === "active") conditions.push(and(eq(cars.isActive, true), eq(cars.isArchived, false))!);
  if (filters.status === "inactive") conditions.push(and(eq(cars.isActive, false), eq(cars.isArchived, false))!);
  if (filters.status === "archived") conditions.push(eq(cars.isArchived, true));
  const where = conditions.length ? and(...conditions) : undefined;
  const [rows, [totalRow]] = await Promise.all([
    db.select().from(cars).where(where).orderBy(asc(cars.displayOrder), asc(cars.name)).limit(PAGE_SIZE).offset((filters.page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(cars).where(where),
  ]);
  const total = totalRow?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (filters.status !== "all") query.set("status", filters.status);

  function pageHref(page: number) {
    const nextQuery = new URLSearchParams(query);
    nextQuery.set("page", String(page));
    return `/admin/cars?${nextQuery.toString()}`;
  }

  function carImage(car: (typeof rows)[number]) {
    return <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-border bg-bg-alt">
      <Image src={car.mainImageUrl} alt={`${car.name} main image`} fill sizes="96px" className="object-cover" unoptimized />
    </div>;
  }

  function statusBadge(car: (typeof rows)[number]) {
    const status = carStatus(car);
    return <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${statusClass(status)}`}>{status}</span>;
  }

  return <div className="mx-auto w-full max-w-7xl space-y-6">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><p className="text-sm font-medium text-text-muted">Fleet</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Car Management</h1><p className="mt-2 text-text-muted">Search and manage your cars.</p></div>
      <Link href="/admin/cars/new" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text hover:opacity-90">Add car</Link>
    </div>

    <form method="get" className="grid gap-3 rounded-2xl border border-border bg-bg p-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
      <div className="space-y-1.5"><label htmlFor="car-search" className="text-sm font-medium">Search cars</label><input id="car-search" name="q" type="search" maxLength={80} defaultValue={filters.q} placeholder="Name, brand, model or registration" className="min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base placeholder:text-text-muted focus-visible:outline-accent" /></div>
      <div className="space-y-1.5"><label htmlFor="car-status" className="text-sm font-medium">Status</label><select id="car-status" name="status" defaultValue={filters.status} className="min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent"><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option></select></div>
      <button type="submit" className="min-h-11 rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt">Apply filters</button>
    </form>

    <section aria-label="Car list" className="overflow-hidden rounded-2xl border border-border bg-bg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5"><h2 className="font-semibold">Cars</h2><p className="text-sm text-text-muted">{total} {total === 1 ? "car" : "cars"}</p></div>
      {rows.length === 0 ? <div className="px-5 py-14 text-center"><p className="text-lg font-semibold">No cars found</p><p className="mt-1 text-sm text-text-muted">Try another search or status filter.</p>{filters.q || filters.status !== "all" ? <Link href="/admin/cars" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-accent">Clear filters</Link> : <Link href="/admin/cars/new" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-accent">Add your first car</Link>}</div> : <>
        <ul className="divide-y divide-border md:hidden">{rows.map((car) => <li key={car.id} className="flex gap-3 p-4">{carImage(car)}<div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="truncate font-semibold">{car.name}</h3>{statusBadge(car)}</div><p className="mt-1 text-sm text-text-muted">{car.brand} {car.model}</p><p className="mt-2 text-sm font-medium">₹{car.dailyRate.toLocaleString("en-IN")} <span className="font-normal text-text-muted">/ day</span></p><p className="mt-1 truncate text-xs text-text-muted">{car.registrationNo}</p><Link href={`/admin/cars/${car.id}/edit`} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-accent">Edit car</Link></div></li>)}</ul>
        <div className="hidden overflow-x-auto md:block"><table className="w-full text-left text-sm"><thead className="bg-bg-alt text-xs uppercase tracking-wide text-text-muted"><tr><th scope="col" className="px-5 py-3">Car</th><th scope="col" className="px-5 py-3">Registration</th><th scope="col" className="px-5 py-3">Daily rate</th><th scope="col" className="px-5 py-3">Status</th><th scope="col" className="px-5 py-3">Actions</th></tr></thead><tbody className="divide-y divide-border">{rows.map((car) => <tr key={car.id} className="hover:bg-bg-alt/60"><th scope="row" className="px-5 py-3 font-medium"><div className="flex items-center gap-3">{carImage(car)}<div><p className="font-semibold">{car.name}</p><p className="mt-1 text-xs font-normal text-text-muted">{car.brand} {car.model}</p></div></div></th><td className="px-5 py-3 text-text-muted">{car.registrationNo}</td><td className="px-5 py-3">₹{car.dailyRate.toLocaleString("en-IN")}</td><td className="px-5 py-3">{statusBadge(car)}</td><td className="px-5 py-3"><Link href={`/admin/cars/${car.id}/edit`} className="inline-flex min-h-11 items-center font-semibold text-accent">Edit</Link></td></tr>)}</tbody></table></div>
      </>}
    </section>
    {pageCount > 1 && <nav aria-label="Car list pages" className="flex items-center justify-between gap-4"><span className="text-sm text-text-muted">Page {filters.page} of {pageCount}</span><div className="flex gap-2"><Link aria-disabled={filters.page <= 1} tabIndex={filters.page <= 1 ? -1 : 0} href={pageHref(Math.max(1, filters.page - 1))} className={`inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-medium ${filters.page <= 1 ? "pointer-events-none opacity-50" : "hover:bg-bg"}`}>Previous</Link><Link aria-disabled={filters.page >= pageCount} tabIndex={filters.page >= pageCount ? -1 : 0} href={pageHref(Math.min(pageCount, filters.page + 1))} className={`inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-medium ${filters.page >= pageCount ? "pointer-events-none opacity-50" : "hover:bg-bg"}`}>Next</Link></div></nav>}
  </div>;
}
