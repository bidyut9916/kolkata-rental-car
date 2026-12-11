"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Share2 } from "lucide-react";
import type { PriceCalculation } from "@/lib/pricing";

type BookingSummary = {
  bookingRef: string;
  startAt: number;
  endAt: number;
  carName: string;
  pickupLocation: { name: string; address: string };
  price: PriceCalculation;
  paymentMethod: "online" | "pay_at_pickup";
  paymentStatus: "unpaid" | "partial" | "paid" | "refunded";
  status: string;
};

function money(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function formatDateTime(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

function paymentStatusLabel(status: BookingSummary["paymentStatus"]) {
  return status === "paid" ? "Paid" : status === "partial" ? "Partially paid" : status === "refunded" ? "Refunded" : "Unpaid";
}

function bookingStatusLabel(status: string) {
  return status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function BookingSuccessPage({ bookingRef }: { bookingRef: string }) {
  const [booking, setBooking] = useState<BookingSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/bookings/${encodeURIComponent(bookingRef)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        let payload: unknown = null;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
        if (!response.ok) {
          const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
            ? payload.error
            : "Unable to load this booking.";
          throw new Error(message);
        }
        return payload as BookingSummary;
      })
      .then(setBooking)
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "Unable to load this booking.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [bookingRef]);

  if (loading) {
    return <main className="min-h-screen bg-bg px-4 py-10 text-text sm:px-6"><div className="mx-auto max-w-3xl rounded-2xl border border-border bg-bg p-6" role="status">Loading your booking summary…</div></main>;
  }

  if (error || !booking) {
    return (
      <main className="min-h-screen bg-bg px-4 py-10 text-text sm:px-6">
        <section className="mx-auto max-w-3xl rounded-2xl border border-border bg-bg p-6" aria-labelledby="booking-unavailable-title">
          <h1 id="booking-unavailable-title" className="text-2xl font-bold">Booking summary unavailable</h1>
          <p role="alert" className="mt-2 text-sm leading-6 text-text-muted">{error || "This booking is not available in the current browser session."}</p>
          <Link href="/" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-btn px-4 text-sm font-semibold text-btn-text">Back to home</Link>
        </section>
      </main>
    );
  }

  const shareText = [
    `Kolkata Car Rental booking ${booking.bookingRef}`,
    `Car: ${booking.carName}`,
    `Pick-up: ${formatDateTime(booking.startAt)} at ${booking.pickupLocation.name}`,
    `Return: ${formatDateTime(booking.endAt)}`,
    `Total: ${money(booking.price.totalAmount)}`,
    `Status: ${bookingStatusLabel(booking.status)}`,
  ].join("\n");
  const shareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  return (
    <main className="min-h-screen bg-bg px-4 py-7 text-text sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl">
        <section className="rounded-2xl border border-border bg-bg p-5 shadow-sm sm:p-7" aria-labelledby="booking-success-title">
          <div className="flex items-start gap-3">
            <CheckCircle2 size={28} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Booking received</p>
              <h1 id="booking-success-title" className="mt-1 text-2xl font-bold sm:text-3xl">Your booking request is recorded</h1>
              <p className="mt-2 text-sm leading-6 text-text-muted">Keep your booking reference for follow-up. The owner will review the request and contact you about next steps.</p>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-border bg-bg-alt px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Booking reference</p>
            <p className="mt-1 text-xl font-bold tracking-wide">{booking.bookingRef}</p>
          </div>

          <section className="mt-6" aria-labelledby="booking-details-title">
            <h2 id="booking-details-title" className="text-lg font-bold">Booking details</h2>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border px-4 py-3"><dt className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Car</dt><dd className="mt-1 font-semibold">{booking.carName}</dd></div>
              <div className="rounded-xl border border-border px-4 py-3"><dt className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Booking status</dt><dd className="mt-1 font-semibold">{bookingStatusLabel(booking.status)}</dd></div>
              <div className="rounded-xl border border-border px-4 py-3"><dt className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Pick-up</dt><dd className="mt-1 font-semibold">{formatDateTime(booking.startAt)}</dd><dd className="mt-1 text-sm text-text-muted">{booking.pickupLocation.name}, {booking.pickupLocation.address}</dd></div>
              <div className="rounded-xl border border-border px-4 py-3"><dt className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Return</dt><dd className="mt-1 font-semibold">{formatDateTime(booking.endAt)}</dd></div>
              <div className="rounded-xl border border-border px-4 py-3"><dt className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Payment method</dt><dd className="mt-1 font-semibold">{booking.paymentMethod === "online" ? "Pay online" : "Pay at pickup"}</dd></div>
              <div className="rounded-xl border border-border px-4 py-3"><dt className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Payment status</dt><dd className="mt-1 font-semibold">{paymentStatusLabel(booking.paymentStatus)}</dd></div>
            </dl>
          </section>

          <section className="mt-6" aria-labelledby="success-price-title">
            <h2 id="success-price-title" className="text-lg font-bold">Price breakdown</h2>
            <dl className="mt-3 divide-y divide-border rounded-xl border border-border px-4">
              <div className="flex justify-between gap-4 py-2 text-sm"><dt className="text-text-muted">Rental ({booking.price.fullDays} days)</dt><dd className="font-semibold">{money(booking.price.baseAmount)}</dd></div>
              {booking.price.extraHours > 0 && <div className="flex justify-between gap-4 py-2 text-sm"><dt className="text-text-muted">Extra hours ({booking.price.extraHours})</dt><dd className="font-semibold">{money(booking.price.extraHourAmount)}</dd></div>}
              <div className="flex justify-between gap-4 py-2 text-sm"><dt className="text-text-muted">Pick-up charge</dt><dd className="font-semibold">{money(booking.price.pickupFee)}</dd></div>
              <div className="flex justify-between gap-4 py-2 text-sm"><dt className="text-text-muted">Return charge</dt><dd className="font-semibold">{money(booking.price.dropFee)}</dd></div>
              {booking.price.addons.map((addon) => <div key={addon.id} className="flex justify-between gap-4 py-2 text-sm"><dt className="text-text-muted">{addon.name}</dt><dd className="font-semibold">{money(addon.price)}</dd></div>)}
              {booking.price.discountAmount > 0 && <div className="flex justify-between gap-4 py-2 text-sm"><dt className="text-text-muted">Discount</dt><dd className="font-semibold">−{money(booking.price.discountAmount)}</dd></div>}
              <div className="flex justify-between gap-4 py-3 font-bold"><dt>Total</dt><dd>{money(booking.price.totalAmount)}</dd></div>
            </dl>
          </section>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <a href={shareUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-btn-text hover:opacity-90"><Share2 size={17} aria-hidden="true" /> Share on WhatsApp</a>
            <Link href="/" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt">Back to home</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
