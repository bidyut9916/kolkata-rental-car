"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

function toKolkataInput(timestamp: number) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(timestamp);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${value("year")}-${value("month")}-${value("day")}T${value("hour")}:${value("minute")}`;
}

function fromKolkataInput(value: string) {
  return new Date(`${value}:00+05:30`).getTime();
}

type Action = "confirm_payment" | "reschedule" | "cancel";

export function BookingManagementActions({
  bookingId,
  status,
  startAt,
  endAt,
  totalAmount,
  amountReceived,
}: {
  bookingId: string;
  status: string;
  startAt: number;
  endAt: number;
  totalAmount: number;
  amountReceived: number;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<Action | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [amount, setAmount] = useState("");
  const [newStart, setNewStart] = useState(toKolkataInput(startAt));
  const [newEnd, setNewEnd] = useState(toKolkataInput(endAt));
  const [cancelReason, setCancelReason] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const canReschedule = ["pending", "awaiting_verification", "awaiting_payment", "confirmed"].includes(status);
  const canCancel = !["cancelled", "rejected", "completed", "returned"].includes(status);
  const canConfirmPayment = !["cancelled", "rejected", "refunded"].includes(status) && amountReceived < totalAmount;

  async function send(action: Action, extra: Record<string, number | string> = {}) {
    setPending(action);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}/manage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ action, ...extra }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const responseError = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
          ? payload.error
          : "The booking could not be updated.";
        throw new Error(responseError);
      }
      setMessage(action === "confirm_payment" ? "Payment recorded and balance updated." : action === "reschedule" ? "Booking rescheduled and price recalculated." : "Booking cancelled.");
      setCancelOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The booking could not be updated.");
    } finally {
      setPending(null);
    }
  }

  function submitReschedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = fromKolkataInput(newStart);
    const end = fromKolkataInput(newEnd);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end <= start) {
      setError("Enter a valid return time after the pick-up time.");
      return;
    }
    if (window.confirm("Reschedule this booking? Current availability will be checked and the price recalculated.")) {
      void send("reschedule", { startAt: start, endAt: end });
    }
  }

  function submitCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = cancelReason.trim();
    if (reason.length < 3 || reason.length > 500) {
      setError("Enter a cancellation reason between 3 and 500 characters.");
      return;
    }
    if (window.confirm("Cancel this booking? This releases its booking hold.")) void send("cancel", { reason });
  }

  function confirmPayment() {
    const parsedAmount = amount.trim() === "" ? undefined : Number(amount);
    if (parsedAmount !== undefined && (!Number.isSafeInteger(parsedAmount) || parsedAmount <= 0)) {
      setError("Enter a positive whole-rupee amount, or leave the field empty to record the full outstanding balance.");
      return;
    }
    void send("confirm_payment", parsedAmount === undefined ? {} : { amountReceived: parsedAmount });
  }

  return <section aria-label="Payment and booking actions" className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
    <div>
      <h2 className="text-lg font-bold">Payment, reschedule & cancellation</h2>
      <p className="mt-1 text-sm text-text-muted">Amounts use whole rupees. Reschedule dates are entered in Kolkata time and the price is recalculated on the server.</p>
    </div>
    {canConfirmPayment && <div className="mt-4 rounded-xl border border-border p-4">
      <h3 className="font-semibold">Confirm payment</h3>
      <p className="mt-1 text-sm text-text-muted">Outstanding: ₹{Math.max(0, totalAmount - amountReceived).toLocaleString("en-IN")}</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
        <label htmlFor="manual-payment-amount" className="flex-1 text-sm font-medium">Amount received (leave blank for full outstanding balance)
          <input id="manual-payment-amount" type="number" min="1" step="1" value={amount} onChange={(event) => setAmount(event.currentTarget.value)} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3" />
        </label>
        <button type="button" disabled={pending !== null} onClick={confirmPayment} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-4 text-sm font-semibold text-btn-text disabled:opacity-60">{pending === "confirm_payment" ? "Saving..." : "Record payment"}</button>
      </div>
    </div>}
    {canReschedule && <form onSubmit={submitReschedule} className="mt-4 rounded-xl border border-border p-4">
      <h3 className="font-semibold">Reschedule booking</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">New pick-up (Kolkata time)
          <input required type="datetime-local" value={newStart} onChange={(event) => setNewStart(event.currentTarget.value)} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3" />
        </label>
        <label className="text-sm font-medium">New return (Kolkata time)
          <input required type="datetime-local" value={newEnd} onChange={(event) => setNewEnd(event.currentTarget.value)} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3" />
        </label>
      </div>
      <button type="submit" disabled={pending !== null} className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt disabled:opacity-60">{pending === "reschedule" ? "Checking availability..." : "Check and reschedule"}</button>
    </form>}
    {canCancel && <div className="mt-4 rounded-xl border border-border p-4">
      <button type="button" aria-expanded={cancelOpen} onClick={() => { setCancelOpen((open) => !open); setError(""); }} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-accent hover:bg-bg-alt">{cancelOpen ? "Close cancellation" : "Cancel booking"}</button>
      {cancelOpen && <form onSubmit={submitCancel} className="mt-3 space-y-3">
        <label htmlFor="booking-cancel-reason" className="block text-sm font-medium">Cancellation reason</label>
        <textarea id="booking-cancel-reason" required minLength={3} maxLength={500} rows={3} value={cancelReason} onChange={(event) => setCancelReason(event.currentTarget.value)} className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
        <button type="submit" disabled={pending !== null} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 text-sm font-semibold text-btn-text disabled:opacity-60">{pending === "cancel" ? "Cancelling..." : "Confirm cancellation"}</button>
      </form>}
    </div>}
    {message && <p role="status" className="mt-3 text-sm font-medium">{message}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-accent">{error}</p>}
  </section>;
}
