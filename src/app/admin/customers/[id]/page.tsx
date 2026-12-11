import Link from "next/link";
import { notFound } from "next/navigation";
import { count, desc, eq, sum } from "drizzle-orm";
import { DocumentViewButton } from "@/components/admin/document-view-button";
import { db } from "@/lib/db/client";
import { bookingDocuments, bookings, cars, customers, locations } from "@/lib/db/app-schema";

function formatDateTime(timestamp: number | null) {
  if (timestamp == null) return "Not recorded";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

function money(amount: number) {
  return `INR ${amount.toLocaleString("en-IN")}`;
}

function titleCase(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const documentLabels: Record<string, string> = {
  aadhaar_front: "Aadhaar card · front",
  aadhaar_back: "Aadhaar card · back",
  licence_front: "Driving licence · front",
  licence_back: "Driving licence · back",
  selfie: "Live selfie",
};

export default async function AdminCustomerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [customer] = await db.select({
    id: customers.id,
    name: customers.name,
    phone: customers.phone,
    whatsapp: customers.whatsapp,
    email: customers.email,
    createdAt: customers.createdAt,
  }).from(customers).where(eq(customers.id, id)).limit(1);
  if (!customer) notFound();

  const [history, [stats], documents] = await Promise.all([
    db.select({
      id: bookings.id,
      bookingRef: bookings.bookingRef,
      startAt: bookings.startAt,
      endAt: bookings.endAt,
      totalAmount: bookings.totalAmount,
      amountReceived: bookings.amountReceived,
      paymentStatus: bookings.paymentStatus,
      status: bookings.status,
      carName: cars.name,
      pickupName: locations.name,
      createdAt: bookings.createdAt,
    }).from(bookings)
      .innerJoin(cars, eq(bookings.carId, cars.id))
      .innerJoin(locations, eq(bookings.pickupLocationId, locations.id))
      .where(eq(bookings.customerId, id)).orderBy(desc(bookings.createdAt)),
    db.select({
      totalBookings: count(),
      lifetimeReceived: sum(bookings.amountReceived),
    }).from(bookings).where(eq(bookings.customerId, id)),
    db.select({
      id: bookingDocuments.id,
      type: bookingDocuments.type,
      mime: bookingDocuments.mime,
      sizeBytes: bookingDocuments.sizeBytes,
      createdAt: bookingDocuments.createdAt,
      deletedAt: bookingDocuments.deletedAt,
      bookingId: bookings.id,
      bookingRef: bookings.bookingRef,
    }).from(bookingDocuments)
      .innerJoin(bookings, eq(bookingDocuments.bookingId, bookings.id))
      .where(eq(bookings.customerId, id)).orderBy(desc(bookingDocuments.createdAt)),
  ]);
  const cancelledCount = history.filter((booking) => booking.status === "cancelled").length;
  const received = Number(stats?.lifetimeReceived ?? 0);

  return <div className="mx-auto max-w-6xl space-y-6">
    <Link href="/admin/customers" className="inline-flex min-h-11 items-center font-semibold text-accent">← Customer Management</Link>
    <header>
      <p className="text-sm font-semibold text-accent">Customer profile</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">{customer.name}</h1>
      <p className="mt-2 text-sm text-text-muted">Customer since {formatDateTime(customer.createdAt)}</p>
    </header>

    <section aria-label="Customer summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <article className="rounded-2xl border border-border bg-bg p-5"><h2 className="text-sm font-semibold text-text-muted">Contact</h2><p className="mt-3"><a href={`tel:${customer.phone}`} className="font-semibold text-accent underline">{customer.phone}</a></p><p className="mt-1 break-all text-sm"><a href={`mailto:${customer.email}`} className="text-accent underline">{customer.email}</a></p><p className="mt-1 text-sm text-text-muted">WhatsApp {customer.whatsapp}</p></article>
      <article className="rounded-2xl border border-border bg-bg p-5"><h2 className="text-sm font-semibold text-text-muted">Total bookings</h2><p className="mt-3 text-3xl font-bold tabular-nums">{(stats?.totalBookings ?? 0).toLocaleString("en-IN")}</p></article>
      <article className="rounded-2xl border border-border bg-bg p-5"><h2 className="text-sm font-semibold text-text-muted">Lifetime money received</h2><p className="mt-3 text-3xl font-bold tabular-nums">{money(received)}</p></article>
      <article className="rounded-2xl border border-border bg-bg p-5"><h2 className="text-sm font-semibold text-text-muted">Cancelled bookings</h2><p className="mt-3 text-3xl font-bold tabular-nums">{cancelledCount.toLocaleString("en-IN")}</p></article>
    </section>

    <section aria-labelledby="customer-history-title" className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <h2 id="customer-history-title" className="text-xl font-bold">Booking history</h2>
      {history.length === 0 ? <p className="mt-3 text-sm text-text-muted">This customer has no booking history.</p> : <ul className="mt-3 divide-y divide-border">
        {history.map((booking) => <li key={booking.id}>
          <Link href={`/admin/bookings/${booking.id}`} className="block rounded-lg py-4 hover:text-accent">
            <span className="flex flex-wrap items-start justify-between gap-2"><span className="font-semibold">{booking.bookingRef}</span><span className="rounded-full bg-bg-alt px-2.5 py-1 text-xs font-semibold">{titleCase(booking.status)}</span></span>
            <span className="mt-2 block text-sm">{booking.carName} · {booking.pickupName}</span>
            <span className="mt-1 block text-sm text-text-muted">{formatDateTime(booking.startAt)} – {formatDateTime(booking.endAt)}</span>
            <span className="mt-2 block text-sm">Total {money(booking.totalAmount)} · Received {money(booking.amountReceived)} · {titleCase(booking.paymentStatus)}</span>
          </Link>
        </li>)}
      </ul>}
    </section>

    <section aria-labelledby="customer-documents-title" className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <h2 id="customer-documents-title" className="text-xl font-bold">Submitted documents</h2>
      <p className="mt-1 text-sm text-text-muted">Private documents are opened through a short-lived link; every link request is audited.</p>
      {documents.length === 0 ? <p className="mt-3 text-sm text-text-muted">No documents have been submitted.</p> : <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {documents.map((document) => <li key={document.id} className="rounded-xl border border-border bg-bg-alt p-4">
          <p className="font-semibold">{documentLabels[document.type] ?? titleCase(document.type)}</p>
          <Link href={`/admin/bookings/${document.bookingId}`} className="mt-1 inline-flex min-h-11 items-center text-sm text-accent underline">Booking {document.bookingRef}</Link>
          <p className="text-xs text-text-muted">{document.deletedAt ? "Deleted" : `${document.mime} · ${(document.sizeBytes / 1024).toFixed(0)} KB`}</p>
          <p className="mt-1 text-xs text-text-muted">Uploaded {formatDateTime(document.createdAt)}</p>
          {document.deletedAt == null && <DocumentViewButton documentId={document.id} />}
        </li>)}
      </ul>}
    </section>
  </div>;
}
