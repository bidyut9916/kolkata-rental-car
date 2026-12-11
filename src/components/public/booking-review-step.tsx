"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import type { PriceCalculation } from "@/lib/pricing";

export type CurrentBookingTerms = {
  id: string;
  versionNo: number;
  content: unknown;
} | null;

export type BookingGpsCapture =
  | { permission: "granted"; latitude: number; longitude: number; accuracy: number }
  | { permission: "denied" | "unavailable" }
  | null;

type Props = {
  quote: PriceCalculation | null;
  terms: CurrentBookingTerms;
  bookingStopped: boolean;
  acceptedTermsVersionId: string | null;
  onAcceptTerms: (versionId: string | null) => void;
  paymentMethod: "online" | "pay_at_pickup" | null;
  carName: string;
  pickupLocationName: string;
  dropLocationName: string;
  pickupDateTime: string;
  returnDateTime: string;
  onBack: () => void;
  onSubmit: () => void;
  submitting: boolean;
  submissionError: string;
  bookingRef: string | null;
  gpsCapture: BookingGpsCapture;
  requestingLocation: boolean;
  onRequestLocation: () => void;
  onClearLocation: () => void;
};

type TermsSection = { title: string; content: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sectionText(value: unknown) {
  if (typeof value === "string") return value.trim();
  if (isRecord(value)) {
    const text = value.content ?? value.body ?? value.text;
    return typeof text === "string" ? text.trim() : "";
  }
  return "";
}

function sectionTitle(value: unknown, fallback: string) {
  if (isRecord(value)) {
    const title = value.title ?? value.name;
    if (typeof title === "string" && title.trim()) return title.trim();
  }
  return fallback
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function termsSections(content: unknown): TermsSection[] {
  const root = isRecord(content) && "sections" in content ? content.sections : content;
  if (Array.isArray(root)) {
    return root.flatMap((section, index) => {
      const text = sectionText(section);
      return text ? [{ title: sectionTitle(section, `Section ${index + 1}`), content: text }] : [];
    });
  }
  if (isRecord(root)) {
    return Object.entries(root).flatMap(([key, value]) => {
      const text = sectionText(value);
      return text ? [{ title: sectionTitle(value, key), content: text }] : [];
    });
  }
  return [];
}

function money(amount: number) {
  return amount < 0
    ? `−₹${Math.abs(amount).toLocaleString("en-IN")}`
    : `₹${amount.toLocaleString("en-IN")}`;
}

function PriceLine({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-text-muted">{label}</dt>
      <dd className="shrink-0 font-semibold">{money(amount)}</dd>
    </div>
  );
}

export function BookingReviewStep({
  quote,
  terms,
  bookingStopped,
  acceptedTermsVersionId,
  onAcceptTerms,
  paymentMethod,
  carName,
  pickupLocationName,
  dropLocationName,
  pickupDateTime,
  returnDateTime,
  onBack,
  onSubmit,
  submitting,
  submissionError,
  bookingRef,
  gpsCapture,
  requestingLocation,
  onRequestLocation,
  onClearLocation,
}: Props) {
  const [termsOpen, setTermsOpen] = useState(false);
  const sections = terms ? termsSections(terms.content) : [];
  const termsAvailable = Boolean(terms && sections.length > 0);
  const termsAccepted = Boolean(terms && acceptedTermsVersionId === terms.id);

  return (
    <section className="mt-5 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6" aria-labelledby="review-step-title">
      <p className="text-sm font-semibold text-accent">Step 6</p>
      <h2 id="review-step-title" className="mt-1 text-xl font-bold">Review your booking</h2>

      <section className="mt-5" aria-labelledby="trip-summary-title">
        <h3 id="trip-summary-title" className="text-base font-bold">Trip summary</h3>
        <dl className="mt-2 grid gap-x-5 divide-y divide-border rounded-xl border border-border bg-bg-alt px-4 sm:grid-cols-2 sm:divide-y-0">
          <div className="py-3"><dt className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Car</dt><dd className="mt-1 text-sm font-semibold">{carName || "Not selected"}</dd></div>
          <div className="py-3"><dt className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Payment method</dt><dd className="mt-1 text-sm font-semibold">{paymentMethod === "online" ? "Pay online" : paymentMethod === "pay_at_pickup" ? "Pay at pickup" : "Not selected"}</dd></div>
          <div className="py-3"><dt className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Pick-up</dt><dd className="mt-1 text-sm font-semibold">{pickupDateTime} · {pickupLocationName}</dd></div>
          <div className="py-3"><dt className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Return</dt><dd className="mt-1 text-sm font-semibold">{returnDateTime} · {dropLocationName}</dd></div>
        </dl>
      </section>

      <section className="mt-6" aria-labelledby="price-breakdown-title">
        <h3 id="price-breakdown-title" className="text-base font-bold">Price breakdown</h3>
        {quote ? (
          <dl className="mt-2 divide-y divide-border rounded-xl border border-border px-4">
            <PriceLine label={`${quote.fullDays} full ${quote.fullDays === 1 ? "day" : "days"} rental`} amount={quote.baseAmount} />
            {quote.extraHours > 0 && <PriceLine label={`${quote.extraHours} extra ${quote.extraHours === 1 ? "hour" : "hours"}`} amount={quote.extraHourAmount} />}
            <PriceLine label="Pick-up charge" amount={quote.pickupFee} />
            <PriceLine label="Return charge" amount={quote.dropFee} />
            {quote.addons.map((addon) => <PriceLine key={addon.id} label={addon.name} amount={addon.price} />)}
            {quote.discountAmount > 0 && <PriceLine label="Discount" amount={-quote.discountAmount} />}
            <div className="flex items-center justify-between gap-4 py-3 text-base font-bold">
              <dt>Total</dt><dd>{money(quote.totalAmount)}</dd>
            </div>
          </dl>
        ) : (
          <p role="alert" className="mt-2 rounded-xl border border-accent bg-bg-alt px-4 py-3 text-sm text-accent">The current quote is unavailable. Go back and recalculate your trip.</p>
        )}
        <p className="mt-2 text-xs text-text-muted">All amounts are in Indian rupees. The final total is recalculated on the server before the booking is saved.</p>
      </section>

      <section className="mt-6 rounded-xl border border-border bg-bg-alt p-4" aria-labelledby="privacy-capture-title">
        <h3 id="privacy-capture-title" className="text-base font-bold">Booking security and location</h3>
        <p className="mt-1 text-sm leading-6 text-text-muted">Your IP address, browser and device details, and reported time zone are recorded on the server for booking security and support. Sharing GPS location is optional and may help with pickup coordination. Your booking will continue if you decline. GPS and IP details are not proof of identity or exact presence.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={onRequestLocation} disabled={requestingLocation || Boolean(bookingRef)} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-bg px-4 text-sm font-semibold hover:bg-bg-alt disabled:cursor-not-allowed disabled:opacity-60">
            {requestingLocation ? "Requesting location…" : gpsCapture?.permission === "granted" ? "Update shared location" : "Share my location"}
          </button>
          {gpsCapture && !bookingRef && <button type="button" onClick={onClearLocation} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">Clear location</button>}
        </div>
        {gpsCapture && <p role="status" className="mt-2 text-sm text-text-muted">
          {gpsCapture.permission === "granted" ? "Your location will be included with this booking." : gpsCapture.permission === "denied" ? "Location access was denied. This is optional; you can still submit your booking." : "Location is unavailable. This is optional; you can still submit your booking."}
        </p>}
      </section>

      <section className="mt-6 rounded-xl border border-border bg-bg-alt p-4" aria-labelledby="booking-terms-title">
        <h3 id="booking-terms-title" className="text-base font-bold">Booking terms</h3>
        {termsAvailable && terms ? (
          <>
            <p className="mt-1 text-sm text-text-muted">Current terms · Version {terms.versionNo}</p>
            <button type="button" onClick={() => setTermsOpen(true)} className="mt-2 inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-2 focus-visible:outline-accent">Read the booking terms</button>
            <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-6">
              <input
                type="checkbox"
                checked={termsAccepted}
                disabled={Boolean(bookingRef)}
                onChange={(event) => onAcceptTerms(event.currentTarget.checked ? terms.id : null)}
                className="mt-1 size-4 accent-accent disabled:cursor-not-allowed"
              />
              <span>I accept the booking terms (version {terms.versionNo}).</span>
            </label>
          </>
        ) : (
          <>
            <p role="status" className="mt-1 text-sm leading-6 text-text-muted">The owner has not published readable booking terms yet. Terms must be available before you can accept them.</p>
            <label className="mt-3 flex min-h-11 items-start gap-3 text-sm leading-6 text-text-muted">
              <input type="checkbox" disabled className="mt-1 size-4 accent-accent" />
              <span>I accept the booking terms.</span>
            </label>
          </>
        )}
        {!termsAccepted && termsAvailable && <p className="mt-1 text-xs text-text-muted">Read the terms and check the box to record your acceptance.</p>}
        {termsAccepted && <p role="status" className="mt-1 text-sm font-semibold text-text">Terms accepted for this booking.</p>}
      </section>

      {submissionError && <p role="alert" className="mt-4 rounded-xl border border-accent bg-bg-alt px-3 py-2 text-sm text-accent">{submissionError}</p>}
      {bookingRef ? (
        <p role="status" className="mt-5 rounded-xl border border-border bg-bg-alt px-4 py-3 text-sm font-semibold">Booking request created. Reference: {bookingRef}</p>
      ) : (
        <button
          type="button"
          onClick={onSubmit}
          disabled={bookingStopped || submitting || !quote || !termsAccepted || !termsAvailable || !paymentMethod}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-btn-text hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {submitting ? "Submitting booking…" : "Submit booking"}
        </button>
      )}

      <div className="mt-5">
        {!bookingRef && <button type="button" onClick={onBack} disabled={submitting} className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt disabled:opacity-60">Back to payment</button>}
      </div>

      <Modal open={termsOpen} onClose={() => setTermsOpen(false)} title={`Booking terms · Version ${terms?.versionNo ?? ""}`}>
        <div className="space-y-5">
          {sections.map((section, index) => (
            <section key={`${section.title}-${index}`}>
              <h3 className="font-bold">{section.title}</h3>
              <p className="mt-1 whitespace-pre-line text-sm leading-6 text-text-muted">{section.content}</p>
            </section>
          ))}
          <button type="button" onClick={() => setTermsOpen(false)} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-4 text-sm font-semibold text-btn-text">Close terms</button>
        </div>
      </Modal>
    </section>
  );
}
