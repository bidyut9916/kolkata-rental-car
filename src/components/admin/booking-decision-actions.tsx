"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function BookingDecisionActions({ bookingId, status }: { bookingId: string; status: string }) {
  const router = useRouter();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (!new Set(["pending", "awaiting_verification", "awaiting_payment"]).has(status)) return null;

  async function decide(action: "approve" | "reject", rejectionReason?: string) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ action, bookingId, ...(action === "reject" ? { reason: rejectionReason } : {}) }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const responseError = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
          ? payload.error
          : "The booking could not be updated.";
        throw new Error(responseError);
      }
      setMessage(action === "approve" ? "Booking approved." : "Booking rejected.");
      setRejectOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The booking could not be updated.");
    } finally {
      setPending(false);
    }
  }

  function submitRejection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim().length < 3 || reason.trim().length > 500) {
      setError("Enter a rejection reason between 3 and 500 characters.");
      return;
    }
    void decide("reject", reason.trim());
  }

  return <section aria-label="Booking decisions" className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
    <h2 className="text-lg font-bold">Booking decision</h2>
    <p className="mt-1 text-sm text-text-muted">Approval rechecks current car availability and any service or booking-stop blocks.</p>
    <div className="mt-4 flex flex-wrap gap-3">
      <button type="button" disabled={pending} onClick={() => {
        if (window.confirm("Approve this booking? Availability will be checked again.")) void decide("approve");
      }} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:opacity-60">
        {pending ? "Saving..." : "Approve booking"}
      </button>
      <button type="button" disabled={pending} onClick={() => { setError(""); setRejectOpen((open) => !open); }} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold text-accent hover:bg-bg-alt disabled:opacity-60">
        Reject booking
      </button>
    </div>
    {rejectOpen && <form onSubmit={submitRejection} className="mt-4 space-y-3">
      <label htmlFor="booking-rejection-reason" className="block text-sm font-medium">Reason for rejection</label>
      <textarea id="booking-rejection-reason" required minLength={3} maxLength={500} rows={3} value={reason} onChange={(event) => setReason(event.currentTarget.value)} className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      <button type="submit" disabled={pending || reason.trim().length < 3} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 text-sm font-semibold text-btn-text disabled:opacity-60">{pending ? "Saving..." : "Confirm rejection"}</button>
    </form>}
    {message && <p role="status" className="mt-3 text-sm font-medium">{message}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-accent">{error}</p>}
  </section>;
}
