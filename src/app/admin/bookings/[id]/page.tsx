import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db } from "@/lib/db/client";
import { BookingDecisionActions } from "@/components/admin/booking-decision-actions";
import { BookingEmailActions } from "@/components/admin/booking-email-actions";
import { BookingManagementActions } from "@/components/admin/booking-management-actions";
import { DocumentViewButton } from "@/components/admin/document-view-button";
import {
  bookingActivity,
  bookingAddons,
  bookingDocuments,
  bookingTech,
  bookings,
  cars,
  customers,
  locations,
  payments,
} from "@/lib/db/app-schema";

function formatDateTime(timestamp: number | null) {
  if (timestamp == null) return "Not recorded";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

function money(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function titleCase(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0 rounded-xl border border-border bg-bg px-4 py-3">
    <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</dt>
    <dd className="mt-1 break-words text-sm font-medium">{children ?? "Not recorded"}</dd>
  </div>;
}

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return <section aria-labelledby={id} className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
    <div className="mb-4"><h2 id={id} className="text-xl font-bold">{title}</h2>{description && <p className="mt-1 text-sm text-text-muted">{description}</p>}</div>
    {children}
  </section>;
}

const documentLabels: Record<string, string> = {
  aadhaar_front: "Aadhaar card · front",
  aadhaar_back: "Aadhaar card · back",
  licence_front: "Driving licence · front",
  licence_back: "Driving licence · back",
  selfie: "Live selfie",
};

export default async function AdminBookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const dropLocation = alias(locations, "drop_location");
  const [booking] = await db.select({
    id: bookings.id,
    bookingRef: bookings.bookingRef,
    startAt: bookings.startAt,
    endAt: bookings.endAt,
    fullDays: bookings.fullDays,
    extraHours: bookings.extraHours,
    baseAmount: bookings.baseAmount,
    extraHourAmount: bookings.extraHourAmount,
    pickupFee: bookings.pickupFee,
    dropFee: bookings.dropFee,
    addonsAmount: bookings.addonsAmount,
    discountAmount: bookings.discountAmount,
    totalAmount: bookings.totalAmount,
    paymentMethod: bookings.paymentMethod,
    paymentStatus: bookings.paymentStatus,
    amountReceived: bookings.amountReceived,
    status: bookings.status,
    termsVersionId: bookings.termsVersionId,
    termsAcceptedAt: bookings.termsAcceptedAt,
    emailVerifiedAt: bookings.emailVerifiedAt,
    customerEmailStatus: bookings.customerEmailStatus,
    adminEmailStatus: bookings.adminEmailStatus,
    holdExpiresAt: bookings.holdExpiresAt,
    cancelReason: bookings.cancelReason,
    createdAt: bookings.createdAt,
    updatedAt: bookings.updatedAt,
    customerName: customers.name,
    customerPhone: customers.phone,
    customerWhatsapp: customers.whatsapp,
    customerEmail: customers.email,
    carName: cars.name,
    pickupName: locations.name,
    pickupAddress: locations.address,
    dropName: dropLocation.name,
    dropAddress: dropLocation.address,
  }).from(bookings)
    .innerJoin(customers, eq(bookings.customerId, customers.id))
    .innerJoin(cars, eq(bookings.carId, cars.id))
    .innerJoin(locations, eq(bookings.pickupLocationId, locations.id))
    .innerJoin(dropLocation, eq(bookings.dropLocationId, dropLocation.id))
    .where(eq(bookings.id, id)).limit(1);

  if (!booking) notFound();

  const [addons, documents, [tech], paymentRows, activity] = await Promise.all([
    db.select({ id: bookingAddons.id, name: bookingAddons.nameSnapshot, price: bookingAddons.priceSnapshot })
      .from(bookingAddons).where(eq(bookingAddons.bookingId, id)),
    db.select({ id: bookingDocuments.id, type: bookingDocuments.type, mime: bookingDocuments.mime, sizeBytes: bookingDocuments.sizeBytes, createdAt: bookingDocuments.createdAt, deletedAt: bookingDocuments.deletedAt })
      .from(bookingDocuments).where(eq(bookingDocuments.bookingId, id)).orderBy(asc(bookingDocuments.createdAt)),
    db.select({
      ip: bookingTech.ip,
      gpsLat: bookingTech.gpsLat,
      gpsLng: bookingTech.gpsLng,
      gpsAccuracyM: bookingTech.gpsAccuracyM,
      gpsPermission: bookingTech.gpsPermission,
      timezone: bookingTech.timezone,
      browser: bookingTech.browser,
      os: bookingTech.os,
      deviceType: bookingTech.deviceType,
      userAgent: bookingTech.userAgent,
      sessionRef: bookingTech.sessionRef,
      createdAt: bookingTech.createdAt,
    }).from(bookingTech).where(eq(bookingTech.bookingId, id)).limit(1),
    db.select({ id: payments.id, provider: payments.provider, orderId: payments.providerOrderId, paymentId: payments.providerPaymentId, amount: payments.amount, status: payments.status, createdAt: payments.createdAt })
      .from(payments).where(eq(payments.bookingId, id)).orderBy(asc(payments.createdAt)),
    db.select({ id: bookingActivity.id, eventType: bookingActivity.eventType, actorType: bookingActivity.actorType, actorId: bookingActivity.actorId, ip: bookingActivity.ip, details: bookingActivity.detailsJson, createdAt: bookingActivity.createdAt })
      .from(bookingActivity).where(eq(bookingActivity.bookingId, id)).orderBy(asc(bookingActivity.createdAt)),
  ]);

  return <div className="mx-auto max-w-6xl space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link href="/admin/bookings" className="inline-flex min-h-11 items-center font-semibold text-accent">← Booking Management</Link>
      <div className="flex flex-wrap items-center gap-2">
        <a href={`https://wa.me/${booking.customerWhatsapp.replace(/\D/g, "")}?${new URLSearchParams({ text: [
          `Kolkata Car Rental booking ${booking.bookingRef}`,
          `Hello ${booking.customerName}, here are your booking details:`,
          `Car: ${booking.carName}`,
          `Pick-up: ${formatDateTime(booking.startAt)} at ${booking.pickupName}, ${booking.pickupAddress}`,
          `Return: ${formatDateTime(booking.endAt)} at ${booking.dropName}, ${booking.dropAddress}`,
          `Total: ${money(booking.totalAmount)}`,
          `Payment status: ${titleCase(booking.paymentStatus)}`,
          `Booking status: ${titleCase(booking.status)}`,
        ].join("\n") }).toString()}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">WhatsApp details</a>
        <a href={`/api/admin/bookings/${encodeURIComponent(booking.id)}/invoice`} className="inline-flex min-h-11 items-center rounded-xl bg-btn px-4 text-sm font-semibold text-btn-text hover:opacity-90">Download invoice PDF</a>
        <span className="rounded-full bg-bg-alt px-3 py-1.5 text-sm font-semibold">{titleCase(booking.status)}</span>
      </div>
    </div>
    <header>
      <p className="text-sm font-semibold text-accent">Booking details</p>
      <h1 className="mt-1 break-all text-3xl font-bold tracking-tight">{booking.bookingRef}</h1>
      <p className="mt-2 text-sm text-text-muted">Received {formatDateTime(booking.createdAt)} · Updated {formatDateTime(booking.updatedAt)}</p>
    </header>

    <BookingDecisionActions bookingId={booking.id} status={booking.status} />
    <BookingManagementActions
      bookingId={booking.id}
      status={booking.status}
      startAt={booking.startAt}
      endAt={booking.endAt}
      totalAmount={booking.totalAmount}
      amountReceived={booking.amountReceived}
    />

    <Section id="booking-customer" title="A. Customer" description="Contact and email verification details.">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Name">{booking.customerName}</Field>
        <Field label="Phone"><a href={`tel:${booking.customerPhone}`} className="text-accent underline">{booking.customerPhone}</a></Field>
        <Field label="WhatsApp"><a href={`https://wa.me/${booking.customerWhatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="text-accent underline">{booking.customerWhatsapp}</a></Field>
        <Field label="Email"><a href={`mailto:${booking.customerEmail}`} className="break-all text-accent underline">{booking.customerEmail}</a></Field>
        <Field label="Email OTP">Verified {formatDateTime(booking.emailVerifiedAt)}</Field>
        <Field label="Customer confirmation email">{titleCase(booking.customerEmailStatus)}</Field>
        <Field label="Admin notification email">{titleCase(booking.adminEmailStatus)}</Field>
      </dl>
      <BookingEmailActions bookingId={booking.id} />
      <div className="mt-5">
        <h3 className="text-sm font-bold">Identity documents</h3>
        {documents.length === 0 ? <p className="mt-2 text-sm text-text-muted">No documents are attached to this booking.</p> : <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {documents.map((document) => <li key={document.id} className="rounded-xl border border-border bg-bg-alt p-3 text-sm">
            <p className="font-semibold">{documentLabels[document.type] ?? titleCase(document.type)}</p>
            <p className="mt-1 text-xs text-text-muted">{document.deletedAt ? "Deleted" : `${document.mime} · ${(document.sizeBytes / 1024).toFixed(0)} KB`}</p>
            <p className="mt-1 text-xs text-text-muted">Uploaded {formatDateTime(document.createdAt)}</p>
            {document.deletedAt == null && <DocumentViewButton documentId={document.id} />}
          </li>)}
        </ul>}
        <p className="mt-2 text-xs text-text-muted">Document contents stay private. Secure viewing is available through the audited document action.</p>
      </div>
    </Section>

    <Section id="booking-information" title="B. Booking" description="Trip, location, duration, price, and accepted terms snapshot.">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Car">{booking.carName}</Field>
        <Field label="Pick-up">{formatDateTime(booking.startAt)}</Field>
        <Field label="Return">{formatDateTime(booking.endAt)}</Field>
        <Field label="Duration">{booking.fullDays} days, {booking.extraHours} extra hours</Field>
        <Field label="Pick-up location">{booking.pickupName} · {booking.pickupAddress}</Field>
        <Field label="Return location">{booking.dropName} · {booking.dropAddress}</Field>
        <Field label="Rental">{money(booking.baseAmount)}</Field>
        <Field label="Extra hours">{money(booking.extraHourAmount)}</Field>
        <Field label="Pick-up charge">{money(booking.pickupFee)}</Field>
        <Field label="Drop charge">{money(booking.dropFee)}</Field>
        <Field label="Add-on total">{money(booking.addonsAmount)}</Field>
        <Field label="Discount">-{money(booking.discountAmount)}</Field>
        <Field label="Total">{money(booking.totalAmount)}</Field>
        <Field label="Terms version">{booking.termsVersionId}</Field>
        <Field label="Terms accepted">{formatDateTime(booking.termsAcceptedAt)}</Field>
        <Field label="Online payment hold">{booking.holdExpiresAt ? formatDateTime(booking.holdExpiresAt) : "No active hold"}</Field>
        {booking.cancelReason && <Field label="Cancellation or rejection reason">{booking.cancelReason}</Field>}
      </dl>
      <div className="mt-4">
        <h3 className="text-sm font-bold">Selected add-ons</h3>
        {addons.length === 0 ? <p className="mt-1 text-sm text-text-muted">No add-ons selected.</p> : <ul className="mt-2 divide-y divide-border rounded-xl border border-border px-4">
          {addons.map((addon) => <li key={addon.id} className="flex justify-between gap-3 py-2 text-sm"><span>{addon.name}</span><span className="font-semibold">{money(addon.price)}</span></li>)}
        </ul>}
      </div>
    </Section>

    <Section id="booking-payment" title="C. Payment" description="Payment state and recorded transactions.">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Method">{booking.paymentMethod === "online" ? "Online" : "Pay at pickup"}</Field>
        <Field label="Payment status">{titleCase(booking.paymentStatus)}</Field>
        <Field label="Total">{money(booking.totalAmount)}</Field>
        <Field label="Amount received">{money(booking.amountReceived)}</Field>
        <Field label="Outstanding">{money(Math.max(0, booking.totalAmount - booking.amountReceived))}</Field>
      </dl>
      <div className="mt-4">
        <h3 className="text-sm font-bold">Transactions</h3>
        {paymentRows.length === 0 ? <p className="mt-1 text-sm text-text-muted">No payment transactions recorded.</p> : <ul className="mt-2 space-y-2">
          {paymentRows.map((payment) => <li key={payment.id} className="rounded-xl border border-border bg-bg-alt p-3 text-sm">
            <p className="font-semibold">{payment.provider} · {titleCase(payment.status)} · {money(payment.amount)}</p>
            <p className="mt-1 break-all text-xs text-text-muted">Order: {payment.orderId ?? "Not available"} · Payment: {payment.paymentId ?? "Not available"}</p>
            <p className="mt-1 text-xs text-text-muted">{formatDateTime(payment.createdAt)}</p>
          </li>)}
        </ul>}
      </div>
    </Section>

    <Section id="booking-technical" title="D. Technical & location" description="Information recorded during booking submission; timestamps are displayed in Kolkata time.">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Captured at">{formatDateTime(tech?.createdAt ?? booking.createdAt)}</Field>
        <Field label="IP address">{tech?.ip ?? "Not recorded"}</Field>
        <Field label="Time zone">{tech?.timezone ?? "Not recorded"}</Field>
        <Field label="Browser">{tech?.browser ?? "Not recorded"}</Field>
        <Field label="Operating system">{tech?.os ?? "Not recorded"}</Field>
        <Field label="Device type">{tech?.deviceType ?? "Not recorded"}</Field>
        <Field label="GPS permission">{tech?.gpsPermission ? titleCase(tech.gpsPermission) : "Not shared"}</Field>
        <Field label="GPS coordinates">{tech?.gpsLat != null && tech.gpsLng != null ? `${tech.gpsLat}, ${tech.gpsLng}` : "Not shared"}</Field>
        <Field label="GPS accuracy">{tech?.gpsAccuracyM != null ? `${tech.gpsAccuracyM} m` : "Not recorded"}</Field>
        <Field label="Session reference">{tech?.sessionRef ?? "Not recorded"}</Field>
        <Field label="User agent"><span className="text-xs">{tech?.userAgent ?? "Not recorded"}</span></Field>
      </dl>
    </Section>

    <Section id="booking-activity" title="E. Activity log" description="Chronological booking and admin events.">
      {activity.length === 0 ? <p className="text-sm text-text-muted">No activity has been recorded.</p> : <ol className="space-y-3">
        {activity.map((event) => <li key={event.id} className="border-l-2 border-border pl-4">
          <p className="font-semibold">{titleCase(event.eventType)}</p>
          <p className="mt-1 text-xs text-text-muted">{formatDateTime(event.createdAt)} · {titleCase(event.actorType)}{event.actorId ? ` · ${event.actorId}` : ""}{event.ip ? ` · IP ${event.ip}` : ""}</p>
          {event.details != null && <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-bg-alt p-3 text-xs text-text-muted">{JSON.stringify(event.details, null, 2)}</pre>}
        </li>)}
      </ol>}
    </Section>
  </div>;
}
