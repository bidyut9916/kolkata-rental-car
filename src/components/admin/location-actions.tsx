"use client";

import { useState } from "react";
import { removeLocation, setLocationActive } from "@/app/admin/locations/actions";

export function LocationActions({
  locationId,
  isActive,
  hasBookings,
}: {
  locationId: string;
  isActive: boolean;
  hasBookings: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  return <div className="flex flex-wrap items-center gap-2">
    <form action={setLocationActive}>
      <input type="hidden" name="locationId" value={locationId} />
      <input type="hidden" name="active" value={String(!isActive)} />
      <button type="submit" className="inline-flex min-h-11 items-center rounded-xl border border-border px-3 text-sm font-semibold hover:bg-bg-alt">{isActive ? "Deactivate" : "Activate"}</button>
    </form>
    {!confirming ? <button type="button" onClick={() => setConfirming(true)} className="inline-flex min-h-11 items-center rounded-xl border border-accent/30 px-3 text-sm font-semibold text-accent hover:bg-accent/5">Remove</button> : <div className="basis-full space-y-2 rounded-xl border border-accent/30 bg-accent/5 p-3" role="group" aria-label="Confirm location removal">
      <p className="text-sm">{hasBookings
        ? "Bookings reference this location. It will be deactivated and kept with booking history."
        : "No bookings currently reference this location. Confirming permanently deletes it."}</p>
      <div className="flex gap-2">
        <form action={removeLocation}>
          <input type="hidden" name="locationId" value={locationId} />
          <button type="submit" className="min-h-11 rounded-xl bg-accent px-3 text-sm font-semibold text-btn-text">Confirm remove</button>
        </form>
        <button type="button" onClick={() => setConfirming(false)} className="min-h-11 rounded-xl border border-border px-3 text-sm font-semibold">Cancel</button>
      </div>
    </div>}
  </div>;
}
