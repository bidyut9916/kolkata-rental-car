"use client";

import { useActionState, useEffect, useState } from "react";
import { submitBookingSearch, type BookingSearchState } from "@/app/booking-search-action";
import { BookingSelect, CarOptionIcon, PickupLocationIcon } from "@/components/public/booking-select";

type BookingOption = { id: string; name: string };

type Props = {
  locations: BookingOption[];
  cars: BookingOption[];
  minDate: string;
  bookingStopNotice: { endAt: number; reason: string } | null;
};

const initialState: BookingSearchState = { error: "", fieldErrors: {} };

export function BookingWidget({ locations, cars, minDate, bookingStopNotice }: Props) {
  const [state, action, pending] = useActionState(submitBookingSearch, initialState);
  const [locationId, setLocationId] = useState("");
  const [carId, setCarId] = useState("");
  const [pickupDate, setPickupDate] = useState("");
  const [dropDate, setDropDate] = useState("");
  const [availability, setAvailability] = useState<{
    key: string;
    results: Record<string, boolean>;
    error: boolean;
  } | null>(null);
  const datesSelected = Boolean(pickupDate && dropDate && dropDate > pickupDate);
  const startAt = datesSelected ? Date.parse(`${pickupDate}T00:00:00+05:30`) : 0;
  const endAt = datesSelected ? Date.parse(`${dropDate}T00:00:00+05:30`) : 0;
  const queryKey = datesSelected && Number.isFinite(startAt) && Number.isFinite(endAt)
    ? `${startAt}:${endAt}:${carId || "all"}`
    : "";
  const currentAvailability = availability?.key === queryKey ? availability.results : {};
  const availabilityError = availability?.key === queryKey && availability.error;
  const carOptions = [
    { id: "", name: "Not sure yet" },
    ...cars.map((car) => ({
      ...car,
      name: currentAvailability[car.id] === true ? `${car.name} · Available`
        : currentAvailability[car.id] === false ? `${car.name} · Unavailable` : car.name,
    })),
  ];
  const errorFor = (field: keyof BookingSearchState["fieldErrors"]) => state.fieldErrors[field];

  useEffect(() => {
    if (!queryKey) return;

    const controller = new AbortController();
    const carsToCheck = carId ? cars.filter((car) => car.id === carId) : cars;
    if (carsToCheck.length === 0) return;

    Promise.all(carsToCheck.map(async (car) => {
      const params = new URLSearchParams({ carId: car.id, startAt: String(startAt), endAt: String(endAt) });
      const response = await fetch(`/api/availability?${params.toString()}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Availability request failed");
      const result = await response.json() as { isAvailable: boolean };
      return [car.id, result.isAvailable] as const;
    }))
      .then((results) => setAvailability({ key: queryKey, results: Object.fromEntries(results), error: false }))
      .catch(() => {
        if (!controller.signal.aborted) setAvailability({ key: queryKey, results: {}, error: true });
      });

    return () => controller.abort();
  }, [cars, carId, queryKey, startAt, endAt]);

  const selectedAvailability = carId ? currentAvailability[carId] : undefined;
  const anyAvailable = Object.values(currentAvailability).some((result) => result === true);
  const checkingAvailability = Boolean(queryKey && availability?.key !== queryKey && cars.length > 0);
  const noCarsAvailable = datesSelected && !carId && !availabilityError && Object.keys(currentAvailability).length > 0 && !checkingAvailability && !anyAvailable;
  const selectedCarUnavailable = datesSelected && selectedAvailability === false;

  return (
    <form id="booking-widget" action={action} autoComplete="off" className="rounded-3xl border border-btn-text/80 bg-bg/65 p-4 shadow-xl backdrop-blur-xl sm:p-5">
      <h2 className="sr-only">Plan your trip</h2>

      {bookingStopNotice && <p role="alert" className="mb-3 rounded-xl border border-accent bg-bg px-3 py-2 text-sm leading-5 text-accent">
        New bookings are paused until {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(bookingStopNotice.endAt)}. {bookingStopNotice.reason}
      </p>}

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
            <input id="booking-pickup-date" name="pickupDate" type="date" min={minDate} required value={pickupDate} onChange={(event) => setPickupDate(event.target.value)} aria-invalid={Boolean(errorFor("pickupDate"))} aria-describedby={errorFor("pickupDate") ? "booking-pickup-date-error" : undefined} className="min-h-12 w-full min-w-0 rounded-xl border border-btn-text bg-bg/75 px-2 text-base sm:px-3" />
            {errorFor("pickupDate") && <p id="booking-pickup-date-error" className="mt-1 text-sm text-accent">{errorFor("pickupDate")}</p>}
          </div>
          <div>
            <label htmlFor="booking-drop-date" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em]">Return</label>
            <input id="booking-drop-date" name="dropDate" type="date" min={minDate} required value={dropDate} onChange={(event) => setDropDate(event.target.value)} aria-invalid={Boolean(errorFor("dropDate"))} aria-describedby={errorFor("dropDate") ? "booking-drop-date-error" : undefined} className="min-h-12 w-full min-w-0 rounded-xl border border-btn-text bg-bg/75 px-2 text-base sm:px-3" />
            {errorFor("dropDate") && <p id="booking-drop-date-error" className="mt-1 text-sm text-accent">{errorFor("dropDate")}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 items-end gap-3">
          <div>
            <label id="booking-car-label" htmlFor="booking-car" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em]">Car</label>
            <BookingSelect id="booking-car" name="carId" labelId="booking-car-label" options={carOptions} value={carId} onChange={setCarId} placeholder="Not sure yet" icon={CarOptionIcon} placement="top" invalid={Boolean(errorFor("carId"))} describedBy={errorFor("carId") ? "booking-car-error" : undefined} />
            {errorFor("carId") && <p id="booking-car-error" className="mt-1 text-sm text-accent">{errorFor("carId")}</p>}
          </div>
          <button type="submit" disabled={Boolean(bookingStopNotice) || pending || locations.length === 0 || checkingAvailability || selectedCarUnavailable || noCarsAvailable} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent px-2 text-sm font-bold text-btn-text transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:px-4">
            {pending ? "Checking…" : bookingStopNotice ? "Bookings paused" : "Get a quote"}
          </button>
        </div>
      </div>

      {datesSelected && <p role="status" aria-live="polite" className={`mt-3 text-sm ${selectedCarUnavailable || noCarsAvailable || availabilityError ? "text-accent" : "text-text-muted"}`}>
        {checkingAvailability
          ? "Checking live availability for your dates…"
          : availabilityError
            ? "Live availability could not be checked. Please try again."
            : selectedCarUnavailable
              ? "This car is unavailable for those dates. Choose another car or dates."
              : noCarsAvailable
                ? "No cars are available for those dates. Choose different dates."
                : carId && selectedAvailability === true
                  ? "This car is available for your dates."
                  : anyAvailable
                    ? `${Object.values(currentAvailability).filter((result) => result === true).length} car(s) available for your dates.`
                    : ""}
      </p>}

      {locations.length === 0 && <p className="mt-2 text-sm text-text-muted">Booking is temporarily unavailable. Please call us for help.</p>}
    </form>
  );
}
