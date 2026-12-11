import Link from "next/link";
import { desc } from "drizzle-orm";
import { headers } from "next/headers";
import { BookingStopForm, BookingStopStatusForm } from "@/components/admin/booking-stop-forms";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { bookingStops } from "@/lib/db/app-schema";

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

export default async function AdminBookingStopsPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const entries = await db.select().from(bookingStops).orderBy(desc(bookingStops.startAt));
  const now = new Date().getTime();

  return <div className="mx-auto w-full max-w-5xl space-y-6">
    <div className="flex flex-wrap gap-3">
      <Link href="/admin" className="inline-flex min-h-11 items-center font-semibold text-accent">← Dashboard</Link>
      <Link href="/admin/content/homepage" className="inline-flex min-h-11 items-center font-semibold text-accent">Edit homepage content</Link>
    </div>
    <header>
      <p className="text-sm font-semibold text-accent">Availability controls</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Stop all website bookings</h1>
      <p className="mt-2 text-sm text-text-muted">Schedule a public booking pause. Existing confirmed bookings remain unaffected.</p>
    </header>

    <BookingStopForm minDate={kolkataToday()} />

    <section aria-labelledby="booking-stop-list-heading" className="space-y-3">
      <div><h2 id="booking-stop-list-heading" className="text-xl font-bold">Scheduled stops</h2><p className="mt-1 text-sm text-text-muted">{entries.length} total · date ranges use Kolkata time.</p></div>
      {entries.length === 0 ? <div className="rounded-2xl border border-border bg-bg p-5 text-sm text-text-muted">No booking stops have been scheduled.</div> : entries.map((entry) => {
        const current = entry.isActive && now >= entry.startAt && now < entry.endAt;
        const upcoming = entry.isActive && now < entry.startAt;
        const status = current ? "Active now" : upcoming ? "Scheduled" : entry.isActive ? "Ended" : "Inactive";
        return <article key={entry.id} className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="font-semibold">{formatWindow(entry.startAt, entry.endAt)}</p><p className={`mt-1 text-sm font-medium ${current ? "text-accent" : "text-text-muted"}`}>{status}</p></div>
            <BookingStopStatusForm stopId={entry.id} isActive={entry.isActive} />
          </div>
          <p className="mt-3 text-sm leading-6 text-text-muted">{entry.reason}</p>
        </article>;
      })}
    </section>
  </div>;
}
