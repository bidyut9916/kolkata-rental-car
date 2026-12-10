"use client";

import { useState } from "react";
import { removeCar } from "@/app/admin/cars/actions";

export function CarRemoveControl({ carId, hasBookings }: { carId: string; hasBookings: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const label = hasBookings ? "Archive car" : "Delete car";

  if (!confirming) {
    return <button type="button" onClick={() => setConfirming(true)} className="min-h-11 rounded-xl border border-accent/30 px-4 text-sm font-semibold text-accent hover:bg-accent/5">{label}</button>;
  }

  return <div className="space-y-3 rounded-xl border border-accent/30 bg-accent/5 p-4" role="group" aria-label={`Confirm ${label.toLowerCase()}`}>
    <p className="text-sm font-medium">{hasBookings
      ? "This car has booking history. It will be archived and made inactive; booking records will remain."
      : "This car has no bookings and will be permanently deleted."}</p>
    <div className="flex flex-wrap gap-2">
      <form action={removeCar}>
        <input type="hidden" name="carId" value={carId} />
        <button type="submit" className="min-h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-btn-text">Confirm {label.toLowerCase()}</button>
      </form>
      <button type="button" onClick={() => setConfirming(false)} className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold">Cancel</button>
    </div>
  </div>;
}
