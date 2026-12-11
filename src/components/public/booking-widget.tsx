"use client";

import { useActionState } from "react";
import { useState } from "react";
import { submitBookingSearch, type BookingSearchState } from "@/app/booking-search-action";
import { BookingSelect, CarOptionIcon, PickupLocationIcon } from "@/components/public/booking-select";

type BookingOption = { id: string; name: string };

type Props = {
  locations: BookingOption[];
  cars: BookingOption[];
  minDate: string;
};

const initialState: BookingSearchState = { error: "", fieldErrors: {} };

export function BookingWidget({ locations, cars, minDate }: Props) {
  const [state, action, pending] = useActionState(submitBookingSearch, initialState);
  const [locationId, setLocationId] = useState("");
  const [carId, setCarId] = useState("");
  const carOptions = [{ id: "", name: "Not sure yet" }, ...cars];
  const errorFor = (field: keyof BookingSearchState["fieldErrors"]) => state.fieldErrors[field];

  return (
    <form id="booking-widget" action={action} autoComplete="off" className="rounded-3xl border border-btn-text/80 bg-bg/65 p-4 shadow-xl backdrop-blur-xl sm:p-5">
      <h2 className="sr-only">Plan your trip</h2>

      {state.error && <p role="alert" className="mb-3 rounded-xl border border-accent bg-bg px-3 py-2 text-sm text-accent">{state.error}</p>}

      <div className="space-y-3">
        <div>
          <label id="booking-location-label" htmlFor="booking-location" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em]">Pickup location</label>
          <BookingSelect id="booking-location" name="locationId" labelId="booking-location-label" options={locations} value={locationId} onChange={setLocationId} placeholder="Select a pickup location" icon={PickupLocationIcon} invalid={Boolean(errorFor("locationId"))} describedBy={errorFor("locationId") ? "booking-location-error" : undefined} />
          {errorFor("locationId") && <p id="booking-location-error" className="mt-1 text-sm text-accent">{errorFor("locationId")}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="booking-pickup-date" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em]">Pick-up</label>
            <input id="booking-pickup-date" name="pickupDate" type="date" min={minDate} required aria-invalid={Boolean(errorFor("pickupDate"))} aria-describedby={errorFor("pickupDate") ? "booking-pickup-date-error" : undefined} className="min-h-12 w-full min-w-0 rounded-xl border border-btn-text bg-bg/75 px-2 text-base sm:px-3" />
            {errorFor("pickupDate") && <p id="booking-pickup-date-error" className="mt-1 text-sm text-accent">{errorFor("pickupDate")}</p>}
          </div>
          <div>
            <label htmlFor="booking-drop-date" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em]">Return</label>
            <input id="booking-drop-date" name="dropDate" type="date" min={minDate} required aria-invalid={Boolean(errorFor("dropDate"))} aria-describedby={errorFor("dropDate") ? "booking-drop-date-error" : undefined} className="min-h-12 w-full min-w-0 rounded-xl border border-btn-text bg-bg/75 px-2 text-base sm:px-3" />
            {errorFor("dropDate") && <p id="booking-drop-date-error" className="mt-1 text-sm text-accent">{errorFor("dropDate")}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 items-end gap-3">
          <div>
            <label id="booking-car-label" htmlFor="booking-car" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em]">Car</label>
            <BookingSelect id="booking-car" name="carId" labelId="booking-car-label" options={carOptions} value={carId} onChange={setCarId} placeholder="Not sure yet" icon={CarOptionIcon} placement="top" invalid={Boolean(errorFor("carId"))} describedBy={errorFor("carId") ? "booking-car-error" : undefined} />
            {errorFor("carId") && <p id="booking-car-error" className="mt-1 text-sm text-accent">{errorFor("carId")}</p>}
          </div>
          <button type="submit" disabled={pending || locations.length === 0} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent px-2 text-sm font-bold text-btn-text transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:px-4">
            {pending ? "Checking…" : "Get a quote"}
          </button>
        </div>
      </div>

      {locations.length === 0 && <p className="mt-2 text-sm text-text-muted">Booking is temporarily unavailable. Please call us for help.</p>}
    </form>
  );
}
