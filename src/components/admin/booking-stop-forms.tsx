"use client";

import { useActionState } from "react";
import {
  createBookingStop,
  initialBookingStopActionState,
  setBookingStopActive,
} from "@/app/admin/stop-bookings/actions";

const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";

export function BookingStopForm({ minDate }: { minDate: string }) {
  const [state, action, pending] = useActionState(createBookingStop, initialBookingStopActionState);
  return <form action={action} className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
    <div><h2 className="text-lg font-bold">Schedule a booking stop</h2><p className="mt-1 text-sm leading-6 text-text-muted">The selected Kolkata dates are inclusive. New booking requests are blocked if the request is made during this window or its rental dates overlap it. Existing confirmed bookings are unchanged.</p></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-medium">Start date (Kolkata) *<input className={inputClass} name="startDate" type="date" min={minDate} required defaultValue={minDate} /></label>
      <label className="block text-sm font-medium">End date (Kolkata, inclusive) *<input className={inputClass} name="endDate" type="date" min={minDate} required defaultValue={minDate} /></label>
      <label className="block text-sm font-medium sm:col-span-2">Optional public reason<textarea className={`${inputClass} min-h-20 py-3`} name="reason" maxLength={300} rows={3} placeholder="For example, bookings are paused while our service is unavailable." /></label>
    </div>
    {state.error && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">{state.error}</p>}
    {state.success && <p role="status" className="rounded-xl border border-border bg-bg-alt p-3 text-sm font-medium">{state.success}</p>}
    <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60">{pending ? "Scheduling…" : "Schedule booking stop"}</button>
  </form>;
}

export function BookingStopStatusForm({ stopId, isActive }: { stopId: string; isActive: boolean }) {
  const [state, action, pending] = useActionState(setBookingStopActive, initialBookingStopActionState);
  const nextActive = !isActive;
  return <form action={action} className="flex flex-wrap items-center gap-3">
    <input type="hidden" name="stopId" value={stopId} />
    <input type="hidden" name="active" value={String(nextActive)} />
    <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt disabled:opacity-60">{pending ? "Saving…" : nextActive ? "Activate stop" : "Deactivate stop"}</button>
    {(state.error || state.success) && <p role={state.error ? "alert" : "status"} className={`text-sm ${state.error ? "text-accent" : "text-text-muted"}`}>{state.error ?? state.success}</p>}
  </form>;
}
