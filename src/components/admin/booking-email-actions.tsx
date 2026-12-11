"use client";

import { useState } from "react";

type Recipient = "customer" | "admin" | "both";

export function BookingEmailActions({ bookingId }: { bookingId: string }) {
  const [pending, setPending] = useState<Recipient | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function resend(recipient: Recipient) {
    setPending(recipient);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}/resend-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ recipient }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const responseError = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
          ? payload.error
          : "The email could not be sent. Check the email configuration and try again.";
        throw new Error(responseError);
      }
      setMessage(recipient === "both" ? "Customer and admin emails sent." : `${recipient === "customer" ? "Customer" : "Admin"} email sent.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The email could not be sent.");
    } finally {
      setPending(null);
    }
  }

  return <div className="mt-4 rounded-xl border border-border bg-bg-alt p-4">
    <h3 className="text-sm font-bold">Resend booking email</h3>
    <p className="mt-1 text-xs text-text-muted">Choose the customer, admin, or both. Resending is recorded in the admin audit log.</p>
    <div className="mt-3 flex flex-wrap gap-2">
      {(["customer", "admin", "both"] as const).map((recipient) => <button key={recipient} type="button" disabled={pending !== null} onClick={() => void resend(recipient)} className="inline-flex min-h-11 items-center rounded-lg border border-border bg-bg px-3 text-sm font-semibold hover:bg-bg-alt disabled:cursor-wait disabled:opacity-60">
        {pending === recipient ? "Sending..." : recipient === "both" ? "Resend both" : `Resend ${recipient}`}
      </button>)}
    </div>
    {message && <p role="status" className="mt-2 text-sm font-medium">{message}</p>}
    {error && <p role="alert" className="mt-2 text-sm text-accent">{error}</p>}
  </div>;
}
