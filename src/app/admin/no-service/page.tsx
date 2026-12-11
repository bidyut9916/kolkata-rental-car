import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { ServiceBlockForm } from "@/components/admin/service-block-form";
import { EndServiceEarlyForm, ServiceCompletionDateForm } from "@/components/admin/service-block-actions";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { cars, serviceBlocks } from "@/lib/db/app-schema";

function kolkataToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function formatWindow(startAt: number, endAt: number) {
  const formatter = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
  return `${formatter.format(startAt)} – ${formatter.format(endAt - 1)}`;
}

export default async function AdminNoServicePage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const [allCars, serviceRows] = await Promise.all([
    db.select({ id: cars.id, name: cars.name, isActive: cars.isActive, isArchived: cars.isArchived })
      .from(cars).orderBy(asc(cars.name)),
    db.select({
      id: serviceBlocks.id,
      carId: serviceBlocks.carId,
      carName: cars.name,
      startAt: serviceBlocks.startAt,
      endAt: serviceBlocks.endAt,
      endedEarlyAt: serviceBlocks.endedEarlyAt,
      reason: serviceBlocks.reason,
      customerMessage: serviceBlocks.customerMessage,
      status: serviceBlocks.status,
    }).from(serviceBlocks).innerJoin(cars, eq(serviceBlocks.carId, cars.id))
      .orderBy(desc(serviceBlocks.startAt)),
  ]);
  const now = new Date().getTime();
  const activeCarIds = new Set(serviceRows.filter((service) => {
    const endAt = service.endedEarlyAt == null ? service.endAt : Math.min(service.endAt, service.endedEarlyAt);
    return (service.status === "scheduled" || service.status === "active") && service.startAt <= now && endAt > now;
  }).map((service) => service.carId));
  const currentlyInService = [...activeCarIds].map((carId) => serviceRows.find((service) => service.carId === carId &&
    (service.status === "scheduled" || service.status === "active") && service.startAt <= now &&
    (service.endedEarlyAt == null ? service.endAt : Math.min(service.endAt, service.endedEarlyAt)) > now)!).filter(Boolean);

  return <div className="mx-auto w-full max-w-5xl space-y-6">
    <div className="flex flex-wrap gap-3">
      <Link href="/admin" className="inline-flex min-h-11 items-center font-semibold text-accent">← Dashboard</Link>
      <Link href="/admin/stop-bookings" className="inline-flex min-h-11 items-center font-semibold text-accent">Stop all bookings</Link>
    </div>
    <header>
      <p className="text-sm font-semibold text-accent">Availability controls</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Car service schedule</h1>
      <p className="mt-2 text-sm text-text-muted">Schedule maintenance and other service periods for individual cars.</p>
    </header>

    <ServiceBlockForm cars={allCars} minDate={kolkataToday()} />

    <section aria-labelledby="currently-in-service-heading" className="space-y-3">
      <div><h2 id="currently-in-service-heading" className="text-xl font-bold">Currently in service</h2><p className="mt-1 text-sm text-text-muted">{currentlyInService.length} {currentlyInService.length === 1 ? "car is" : "cars are"} in service right now.</p></div>
      {currentlyInService.length === 0 ? <div className="rounded-2xl border border-border bg-bg p-5 text-sm text-text-muted">No cars are currently in service.</div> : currentlyInService.map((service) => <article key={service.id} className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5"><h3 className="font-semibold">{service.carName}</h3><p className="mt-1 text-sm text-text-muted">{formatWindow(service.startAt, service.endedEarlyAt == null ? service.endAt : Math.min(service.endAt, service.endedEarlyAt))}</p><p className="mt-3 text-sm leading-6">{service.reason}</p></article>)}
    </section>

    <section aria-labelledby="service-list-heading" className="space-y-3">
      <div><h2 id="service-list-heading" className="text-xl font-bold">Service history and schedule</h2><p className="mt-1 text-sm text-text-muted">{serviceRows.length} total service blocks.</p></div>
      {serviceRows.length === 0 ? <div className="rounded-2xl border border-border bg-bg p-5 text-sm text-text-muted">No service periods have been scheduled.</div> : serviceRows.map((service) => <article key={service.id} className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{service.carName}</h3><p className="mt-1 text-sm text-text-muted">{formatWindow(service.startAt, service.endAt)}</p></div><span className="inline-flex rounded-full border border-border bg-bg-alt px-3 py-1 text-xs font-semibold capitalize">{service.status}</span></div>
        <p className="mt-3 text-sm leading-6">{service.reason}</p>
        {service.customerMessage && <p className="mt-2 text-sm leading-6 text-text-muted">Customer message: {service.customerMessage}</p>}
        {(service.status === "scheduled" || service.status === "active") && service.endedEarlyAt == null && <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2"><ServiceCompletionDateForm serviceBlockId={service.id} currentCompletionDate={dateInput(service.endAt - 1)} minDate={kolkataToday()} /><EndServiceEarlyForm serviceBlockId={service.id} canEnd={service.startAt <= now && service.endAt > now} /></div>}
      </article>)}
    </section>
  </div>;
}

function dateInput(timestamp: number) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(timestamp);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}
