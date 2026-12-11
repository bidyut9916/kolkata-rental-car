"use client";

import { useActionState } from "react";
import { createServiceBlock, initialServiceBlockActionState } from "@/app/admin/no-service/actions";

type CarOption = { id: string; name: string; isActive: boolean; isArchived: boolean };
const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";

export function ServiceBlockForm({ cars, minDate }: { cars: CarOption[]; minDate: string }) {
  const [state, action, pending] = useActionState(createServiceBlock, initialServiceBlockActionState);
  return <form action={action} className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
    <div><h2 className="text-lg font-bold">Schedule car service</h2><p className="mt-1 text-sm leading-6 text-text-muted">The selected completion date is inclusive and all dates use Kolkata time. A car cannot be booked during an overlapping service period.</p></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-medium">Car *<select className={inputClass} name="carId" required defaultValue=""><option value="" disabled>Select a car</option>{cars.map((car) => <option key={car.id} value={car.id}>{car.name}{car.isArchived ? " · Archived" : car.isActive ? " · Active" : " · Inactive"}</option>)}</select></label>
      <label className="block text-sm font-medium">Reason *<input className={inputClass} name="reason" required minLength={2} maxLength={500} placeholder="Routine maintenance" /></label>
      <label className="block text-sm font-medium">Start date (Kolkata) *<input className={inputClass} name="startDate" type="date" min={minDate} required defaultValue={minDate} /></label>
      <label className="block text-sm font-medium">Expected completion date (inclusive) *<input className={inputClass} name="completionDate" type="date" min={minDate} required defaultValue={minDate} /></label>
      <label className="block text-sm font-medium sm:col-span-2">Optional customer message<textarea className={`${inputClass} min-h-20 py-3`} name="customerMessage" maxLength={300} rows={3} placeholder="Your car is temporarily unavailable for the selected dates." /></label>
    </div>
    {state.error && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">{state.error}</p>}
    {state.success && <p role="status" className="rounded-xl border border-border bg-bg-alt p-3 text-sm font-medium">{state.success}</p>}
    <button type="submit" disabled={pending || cars.length === 0} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60">{pending ? "Scheduling…" : "Schedule service"}</button>
  </form>;
}
