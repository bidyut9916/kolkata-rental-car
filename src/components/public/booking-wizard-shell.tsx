"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { BookingSelect, CarOptionIcon, PickupLocationIcon } from "@/components/public/booking-select";
import { CustomerDetailsForm, type CustomerDetailsValues } from "@/components/public/customer-details-form";
import { IdentityDocumentsForm } from "@/components/public/identity-documents-form";
import { SelfieCapture } from "@/components/public/selfie-capture";
import { EmailOtpForm } from "@/components/public/email-otp-form";
import { BookingReviewStep, type BookingGpsCapture, type CurrentBookingTerms } from "@/components/public/booking-review-step";
import type { PriceCalculation } from "@/lib/pricing";
import type { CustomerDocumentType, VerifiedCustomerDocument } from "@/lib/uploads/customer-document-policy";

const steps = ["Trip", "Details", "Verify", "Add-ons", "Payment", "Review"];
const fieldClass = "min-h-12 w-full rounded-xl border border-border bg-bg px-3 text-base text-text focus-visible:outline-accent";

type CarOption = { id: string; name: string; dailyRate: number };
type LocationOption = { id: string; name: string; charge: number; isFree: boolean };
type AddonOption = { id: string; name: string; description: string; price: number };
type Trip = {
  carId: string;
  carName: string;
  locationId: string;
  locationName: string;
  pickupDate: string;
  dropDate: string;
};
type Props = {
  initialTrip: Trip;
  cars: CarOption[];
  locations: LocationOption[];
  addons: AddonOption[];
  currentTerms: CurrentBookingTerms;
  bookingStopNotice: { startAt: number; endAt: number; reason: string } | null;
  minRentalHours: number;
  minDate: string;
};
type AvailabilityState = { key: string; available: boolean | null; error: boolean } | null;

function durationHours(startAt: number, endAt: number) {
  if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) return null;
  return Math.ceil((endAt - startAt) / 3_600_000);
}

function durationLabel(hours: number | null) {
  if (hours == null) return "Choose a valid pick-up and return time to see trip duration.";
  const days = Math.floor(hours / 24);
  const extraHours = hours - days * 24;
  const parts = [];
  if (days > 0) parts.push(`${days} ${days === 1 ? "day" : "days"}`);
  if (extraHours > 0) parts.push(`${extraHours} ${extraHours === 1 ? "hour" : "hours"}`);
  return parts.length > 0 ? parts.join(" ") : "Less than one hour";
}

function kolkataEpoch(date: string, time: string) {
  if (!date || !time) return Number.NaN;
  return Date.parse(`${date}T${time}:00+05:30`);
}

function responseError(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string") {
    return payload.error;
  }
  return fallback;
}

export function BookingWizardShell({ initialTrip, cars, locations, addons, currentTerms, bookingStopNotice, minRentalHours, minDate }: Props) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [carId, setCarId] = useState(initialTrip.carId);
  const [pickupLocationId, setPickupLocationId] = useState(initialTrip.locationId);
  const [dropLocationId, setDropLocationId] = useState(initialTrip.locationId);
  const [pickupDate, setPickupDate] = useState(initialTrip.pickupDate);
  const [pickupTime, setPickupTime] = useState("10:00");
  const [dropDate, setDropDate] = useState(initialTrip.dropDate);
  const [dropTime, setDropTime] = useState("10:00");
  const [availability, setAvailability] = useState<AvailabilityState>(null);
  const [tripError, setTripError] = useState("");
  const [checkingQuote, setCheckingQuote] = useState(false);
  const [priceQuote, setPriceQuote] = useState<PriceCalculation | null>(null);
  const [customerDetails, setCustomerDetails] = useState<CustomerDetailsValues>({
    name: "",
    phone: "",
    whatsapp: "",
    email: "",
    sameWhatsapp: false,
  });
  const [verificationStage, setVerificationStage] = useState<"documents" | "selfie" | "otp">("documents");
  const [customerDocuments, setCustomerDocuments] = useState<Partial<Record<Exclude<CustomerDocumentType, "selfie">, VerifiedCustomerDocument>>>({});
  const [selfieDocument, setSelfieDocument] = useState<VerifiedCustomerDocument | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [addonsError, setAddonsError] = useState("");
  const [checkingAddonsQuote, setCheckingAddonsQuote] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"online" | "pay_at_pickup" | null>(null);
  const [paymentError, setPaymentError] = useState("");
  const [acceptedTermsVersionId, setAcceptedTermsVersionId] = useState<string | null>(null);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingSubmissionError, setBookingSubmissionError] = useState("");
  const [bookingRef, setBookingRef] = useState<string | null>(null);
  const bookingIdempotencyKey = useRef<string | null>(null);
  const [gpsCapture, setGpsCapture] = useState<BookingGpsCapture>(null);
  const [requestingLocation, setRequestingLocation] = useState(false);

  const startAt = kolkataEpoch(pickupDate, pickupTime);
  const endAt = kolkataEpoch(dropDate, dropTime);
  const hours = durationHours(startAt, endAt);
  const availabilityKey = carId && hours != null
    ? `${carId}:${startAt}:${endAt}`
    : "";
  const availabilityMatches = Boolean(availabilityKey && availability?.key === availabilityKey);
  const isCheckingAvailability = Boolean(availabilityKey && !availabilityMatches);
  const carAvailable = availabilityMatches && availability?.available === true;
  const availabilityFailed = availabilityMatches && availability?.error === true;
  const selectedCar = cars.find((car) => car.id === carId);
  const selectedPickup = locations.find((location) => location.id === pickupLocationId);
  const selectedDrop = locations.find((location) => location.id === dropLocationId);
  const periodValid = Number.isFinite(startAt) && Number.isFinite(endAt) && hours != null && hours >= minRentalHours;

  useEffect(() => {
    if (!availabilityKey) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ carId, startAt: String(startAt), endAt: String(endAt) });
    fetch(`/api/availability?${params.toString()}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(responseError(payload, "Unable to check availability."));
        return payload as { isAvailable: boolean };
      })
      .then((result) => setAvailability({ key: availabilityKey, available: result.isAvailable, error: false }))
      .catch(() => {
        if (!controller.signal.aborted) setAvailability({ key: availabilityKey, available: null, error: true });
      });
    return () => controller.abort();
  }, [availabilityKey, carId, startAt, endAt]);

  async function continueFromTrip() {
    setTripError("");
    if (!selectedCar || !selectedPickup || !selectedDrop) {
      setTripError("Choose a car, pickup point, and return point.");
      return;
    }
    if (!periodValid) {
      setTripError(`Choose future trip times at least ${minRentalHours} hours apart.`);
      return;
    }

    setCheckingQuote(true);
    try {
      const [availabilityResponse, quoteResponse] = await Promise.all([
        fetch(`/api/availability?${new URLSearchParams({ carId, startAt: String(startAt), endAt: String(endAt) })}`, { cache: "no-store" }),
        fetch("/api/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            carId,
            startAt,
            endAt,
            pickupLocationId,
            dropLocationId,
            addonIds: [],
          }),
        }),
      ]);
      const [availabilityPayload, quotePayload]: [unknown, unknown] = await Promise.all([
        availabilityResponse.json(),
        quoteResponse.json(),
      ]);
      if (!availabilityResponse.ok) throw new Error(responseError(availabilityPayload, "Unable to check availability."));
      if (!(availabilityPayload as { isAvailable: boolean }).isAvailable) {
        setAvailability({ key: availabilityKey, available: false, error: false });
        throw new Error("This car is no longer available for those dates. Choose another trip.");
      }
      if (!quoteResponse.ok) throw new Error(responseError(quotePayload, "Unable to validate this trip."));

      const price = (quotePayload as { price?: PriceCalculation }).price;
      if (!price || !Number.isSafeInteger(price.totalAmount)) throw new Error("Unable to validate this trip. Please try again.");
      setAvailability({ key: availabilityKey, available: true, error: false });
      setPriceQuote(price);
      setStep(1);
    } catch (error) {
      setTripError(error instanceof Error ? error.message : "Unable to validate this trip. Please try again.");
    } finally {
      setCheckingQuote(false);
    }
  }

  async function continueFromAddons() {
    setAddonsError("");
    setCheckingAddonsQuote(true);
    try {
      const response = await fetch("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          carId,
          startAt,
          endAt,
          pickupLocationId,
          dropLocationId,
          addonIds: selectedAddonIds,
        }),
      });
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (!response.ok) throw new Error(responseError(payload, "Unable to update your quote. Please review your trip details."));
      const price = (payload as { price?: PriceCalculation } | null)?.price;
      if (!price || !Number.isSafeInteger(price.totalAmount)) throw new Error("Unable to update your quote. Please try again.");
      setPriceQuote(price);
      setStep(4);
    } catch (error) {
      setAddonsError(error instanceof Error ? error.message : "Unable to update your quote. Please try again.");
    } finally {
      setCheckingAddonsQuote(false);
    }
  }

  function continueFromPayment() {
    if (!paymentMethod) {
      setPaymentError("Choose how you would like to pay.");
      return;
    }
    setPaymentError("");
    setStep(5);
  }

  function requestBookingLocation() {
    setGpsCapture(null);
    if (!navigator.geolocation) {
      setGpsCapture({ permission: "unavailable" });
      return;
    }
    setRequestingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsCapture({
          permission: "granted",
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
        setRequestingLocation(false);
      },
      (error) => {
        setGpsCapture({ permission: error.code === 1 ? "denied" : "unavailable" });
        setRequestingLocation(false);
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  async function submitBooking() {
    setBookingSubmissionError("");
    if (bookingStopNotice) {
      setBookingSubmissionError(`New bookings are paused until ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(bookingStopNotice.endAt)}. ${bookingStopNotice.reason}`);
      return;
    }
    if (!priceQuote || !paymentMethod || !acceptedTermsVersionId || !currentTerms || acceptedTermsVersionId !== currentTerms.id) {
      setBookingSubmissionError("Choose a payment method and accept the current booking terms before submitting.");
      return;
    }
    const documents = [
      customerDocuments.aadhaar_front,
      customerDocuments.aadhaar_back,
      customerDocuments.licence_front,
      customerDocuments.licence_back,
      selfieDocument,
    ].filter((document): document is VerifiedCustomerDocument => Boolean(document))
      .map(({ documentType, objectKey }) => ({ documentType, objectKey }));
    if (documents.length !== 5) {
      setBookingSubmissionError("Upload and verify all identity documents before submitting.");
      return;
    }

    bookingIdempotencyKey.current ??= window.crypto.randomUUID();
    setBookingSubmitting(true);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          idempotencyKey: bookingIdempotencyKey.current,
          customer: {
            name: customerDetails.name,
            phone: customerDetails.phone,
            whatsapp: customerDetails.whatsapp,
            email: customerDetails.email,
          },
          carId,
          startAt,
          endAt,
          expectedTotal: priceQuote.totalAmount,
          pickupLocationId,
          dropLocationId,
          addonIds: selectedAddonIds,
          paymentMethod,
          acceptedTermsVersionId,
          documents,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          gps: gpsCapture,
        }),
      });
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (response.status === 409 && payload && typeof payload === "object" && "price" in payload) {
        const updatedPrice = payload.price as PriceCalculation | undefined;
        if (updatedPrice && Number.isSafeInteger(updatedPrice.totalAmount)) setPriceQuote(updatedPrice);
      }
      if (!response.ok) throw new Error(responseError(payload, "Unable to submit the booking."));
      if (!payload || typeof payload !== "object" || !("bookingRef" in payload) || typeof payload.bookingRef !== "string") {
        throw new Error("The booking response was incomplete. Retry submission to check its status.");
      }
      setBookingRef(payload.bookingRef);
      router.push(`/booking/${encodeURIComponent(payload.bookingRef)}`);
    } catch (error) {
      setBookingSubmissionError(error instanceof Error ? error.message : "Unable to submit the booking. Please try again.");
    } finally {
      setBookingSubmitting(false);
    }
  }

  const currentStep = steps[step]!;
  const progress = Math.round(((step + 1) / steps.length) * 100);

  return (
    <main className="min-h-screen bg-bg px-4 py-6 text-text sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-text-muted hover:text-text">
          <ArrowLeft size={17} aria-hidden="true" /> Back to home
        </Link>

        <header className="mt-5">
          <p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Secure booking</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Book your car</h1>
          <p className="mt-2 text-base leading-7 text-text-muted">Enter your trip details to get started.</p>
        </header>

        {bookingStopNotice && <p role="alert" className="mt-5 rounded-xl border border-accent bg-bg-alt p-4 text-sm leading-6 text-accent">New bookings are paused until {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(bookingStopNotice.endAt)}. {bookingStopNotice.reason}</p>}

        <section className="mt-7 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6" aria-label="Booking progress">
          <div className="flex items-center justify-between gap-3 text-sm">
            <p className="font-semibold">Step {step + 1} of {steps.length} <span className="font-normal text-text-muted">· {currentStep}</span></p>
            <p className="text-text-muted">{progress}% complete</p>
          </div>
          <div role="progressbar" aria-label="Booking progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1} aria-valuetext={`Step ${step + 1} of ${steps.length}: ${currentStep}`} className="mt-3 h-2 overflow-hidden rounded-full bg-bg-alt">
            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${progress}%` }} />
          </div>
          <ol className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="Booking steps">
            {steps.map((label, index) => (
              <li key={label} aria-current={index === step ? "step" : undefined} className={`flex items-center gap-2 text-xs font-medium sm:flex-col sm:gap-1.5 ${index <= step ? "text-text" : "text-text-muted"}`}>
                <span className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${index === step ? "border-accent bg-accent text-btn-text" : index < step ? "border-accent bg-bg-alt text-accent" : "border-border bg-bg text-text-muted"}`}>
                  {index + 1}
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ol>
        </section>

        {step === 0 ? (
          <section className="mt-5 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6" aria-labelledby="trip-step-title">
            <p className="text-sm font-semibold text-accent">Step 1</p>
            <h2 id="trip-step-title" className="mt-1 text-xl font-bold">Trip details</h2>
            <p className="mt-1 text-sm leading-6 text-text-muted">Choose your car, pickup points, and trip times. Dates and times are in Kolkata time.</p>

            {tripError && <p role="alert" className="mt-4 rounded-xl border border-accent bg-bg-alt px-3 py-2 text-sm text-accent">{tripError}</p>}

            <div className="mt-5 space-y-4">
              <div>
                <label id="book-car-label" htmlFor="book-car" className="mb-1.5 block text-sm font-semibold">Car</label>
                <BookingSelect id="book-car" name="carId" labelId="book-car-label" options={cars.map(({ id, name, dailyRate }) => ({ id, name: `${name} · ₹${dailyRate.toLocaleString("en-IN")}/day` }))} value={carId} onChange={(value) => { setCarId(value); setTripError(""); }} placeholder="Select a car" icon={CarOptionIcon} invalid={!carId && Boolean(tripError)} />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label id="book-pickup-location-label" htmlFor="book-pickup-location" className="mb-1.5 block text-sm font-semibold">Pickup location</label>
                  <BookingSelect id="book-pickup-location" name="pickupLocationId" labelId="book-pickup-location-label" options={locations.map(({ id, name }) => ({ id, name }))} value={pickupLocationId} onChange={(value) => { setPickupLocationId(value); setTripError(""); }} placeholder="Select pickup location" icon={PickupLocationIcon} invalid={!pickupLocationId && Boolean(tripError)} />
                  {selectedPickup && <p className="mt-1.5 text-xs text-text-muted">{selectedPickup.isFree ? "Free pickup" : `₹${selectedPickup.charge.toLocaleString("en-IN")} pickup charge`}</p>}
                </div>
                <div>
                  <label id="book-drop-location-label" htmlFor="book-drop-location" className="mb-1.5 block text-sm font-semibold">Return location</label>
                  <BookingSelect id="book-drop-location" name="dropLocationId" labelId="book-drop-location-label" options={locations.map(({ id, name }) => ({ id, name }))} value={dropLocationId} onChange={(value) => { setDropLocationId(value); setTripError(""); }} placeholder="Select return location" icon={PickupLocationIcon} invalid={!dropLocationId && Boolean(tripError)} />
                  {selectedDrop && <p className="mt-1.5 text-xs text-text-muted">{selectedDrop.isFree ? "Free return" : `₹${selectedDrop.charge.toLocaleString("en-IN")} return charge`}</p>}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <fieldset className="min-w-0">
                  <legend className="mb-1.5 text-sm font-semibold">Pick-up</legend>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(7rem,0.72fr)] gap-2">
                    <input aria-label="Pick-up date" type="date" min={minDate} required value={pickupDate} onChange={(event) => {
                      const nextDate = event.target.value;
                      setPickupDate(nextDate);
                      setTripError("");
                      if (dropDate && nextDate && dropDate < nextDate) setDropDate("");
                    }} className={fieldClass} />
                    <input aria-label="Pick-up time, Kolkata time" type="time" required value={pickupTime} onChange={(event) => { setPickupTime(event.target.value); setTripError(""); }} className={fieldClass} />
                  </div>
                </fieldset>
                <fieldset className="min-w-0">
                  <legend className="mb-1.5 text-sm font-semibold">Return</legend>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(7rem,0.72fr)] gap-2">
                    <input aria-label="Return date" type="date" min={pickupDate || minDate} required value={dropDate} onChange={(event) => { setDropDate(event.target.value); setTripError(""); }} className={fieldClass} />
                    <input aria-label="Return time, Kolkata time" type="time" required value={dropTime} onChange={(event) => { setDropTime(event.target.value); setTripError(""); }} className={fieldClass} />
                  </div>
                </fieldset>
              </div>

              <div className="rounded-xl border border-border bg-bg-alt px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Trip duration</p>
                <p className="mt-1 text-base font-semibold">{durationLabel(hours)}</p>
                {hours != null && hours < minRentalHours && <p className="mt-1 text-sm text-accent">Minimum rental is {minRentalHours} hours.</p>}
                {carId && periodValid && <p role="status" aria-live="polite" className={`mt-1 text-sm ${availabilityFailed || (availabilityMatches && availability?.available === false) ? "text-accent" : "text-text-muted"}`}>
                  {isCheckingAvailability ? "Checking availability…" : availabilityFailed ? "Availability check failed. Please try again." : availabilityMatches && availability?.available === false ? "This car is unavailable for these dates." : carAvailable ? "This car is available for these dates." : ""}
                </p>}
              </div>

              <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
                <Link href="/" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt">Cancel</Link>
                <button type="button" onClick={continueFromTrip} disabled={checkingQuote || isCheckingAvailability} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-btn-text hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
                  {checkingQuote ? "Checking trip…" : "Continue to customer details"}
                </button>
              </div>
            </div>
          </section>
        ) : step === 1 ? (
          <CustomerDetailsForm
            values={customerDetails}
            onChange={setCustomerDetails}
            onBack={() => setStep(0)}
            onContinue={() => setStep(2)}
          />
        ) : step === 2 && verificationStage === "documents" ? (
          <IdentityDocumentsForm
            uploaded={customerDocuments}
            onUploadStarted={(type) => setCustomerDocuments((current) => {
              const next = { ...current };
              delete next[type];
              return next;
            })}
            onUploaded={(document) => setCustomerDocuments((current) => ({ ...current, [document.documentType]: document }))}
            onBack={() => setStep(1)}
            onContinue={() => setVerificationStage("selfie")}
          />
        ) : step === 2 && verificationStage === "selfie" ? (
          <SelfieCapture
            uploaded={selfieDocument}
            onUploadStarted={() => setSelfieDocument(null)}
            onUploaded={setSelfieDocument}
            onBack={() => setVerificationStage("documents")}
            onContinue={() => setVerificationStage("otp")}
          />
        ) : step === 2 ? (
          <EmailOtpForm
            email={customerDetails.email}
            onBack={() => setVerificationStage("selfie")}
            onVerified={() => setStep(3)}
          />
        ) : step === 3 ? (
          <section className="mt-5 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6" aria-labelledby="addons-step-title">
            <p className="text-sm font-semibold text-accent">Step 4</p>
            <h2 id="addons-step-title" className="mt-1 text-xl font-bold">Optional add-ons</h2>
            <p className="mt-1 text-sm leading-6 text-text-muted">Choose any extras for your trip. Prices and availability are set by the rental owner.</p>

            {addonsError && <p role="alert" className="mt-4 rounded-xl border border-accent bg-bg-alt px-3 py-2 text-sm text-accent">{addonsError}</p>}
            {addons.length > 0 ? (
              <fieldset className="mt-5 space-y-3">
                <legend className="sr-only">Available add-ons</legend>
                {addons.map((addon) => {
                  const checked = selectedAddonIds.includes(addon.id);
                  return (
                    <label key={addon.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${checked ? "border-accent bg-bg-alt" : "border-border hover:bg-bg-alt"}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => {
                          setSelectedAddonIds((current) => event.target.checked
                            ? [...current, addon.id]
                            : current.filter((id) => id !== addon.id));
                          setAddonsError("");
                        }}
                        className="mt-1 size-4 accent-accent"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                          <span className="font-semibold">{addon.name}</span>
                          <span className="whitespace-nowrap text-sm font-bold text-accent">₹{addon.price.toLocaleString("en-IN")}</span>
                        </span>
                        {addon.description && <span className="mt-1 block text-sm leading-6 text-text-muted">{addon.description}</span>}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            ) : (
              <p className="mt-5 rounded-xl border border-border bg-bg-alt px-4 py-3 text-sm text-text-muted">There are no optional add-ons available for this booking.</p>
            )}

            <div className="mt-5 rounded-xl border border-border bg-bg-alt px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">Current estimate</p>
              <p className="mt-1 text-lg font-bold">{priceQuote == null ? "—" : `₹${priceQuote.totalAmount.toLocaleString("en-IN")}`}</p>
              <p className="mt-1 text-xs text-text-muted">Your total will be recalculated securely with these selections before continuing.</p>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
              <button type="button" onClick={() => setStep(2)} className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt">Back to verification</button>
              <button type="button" onClick={() => void continueFromAddons()} disabled={checkingAddonsQuote} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-btn-text hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">{checkingAddonsQuote ? "Updating quote…" : "Continue to payment"}</button>
            </div>
          </section>
        ) : step === 4 ? (
          <section className="mt-5 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6" aria-labelledby="payment-step-title">
            <p className="text-sm font-semibold text-accent">Step 5</p>
            <h2 id="payment-step-title" className="mt-1 text-xl font-bold">Choose how to pay</h2>
            <p className="mt-1 text-sm leading-6 text-text-muted">Select a payment method for this booking.</p>

            {paymentError && <p role="alert" className="mt-4 rounded-xl border border-accent bg-bg-alt px-3 py-2 text-sm text-accent">{paymentError}</p>}
            <fieldset className="mt-5 space-y-3">
              <legend className="sr-only">Payment method</legend>
              {([
                { value: "online", title: "Pay online", description: "Pay securely online as part of the booking process." },
                { value: "pay_at_pickup", title: "Pay at pickup", description: "Pay when you collect the car." },
              ] as const).map((option) => {
                const selected = paymentMethod === option.value;
                return (
                  <label key={option.value} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${selected ? "border-accent bg-bg-alt" : "border-border hover:bg-bg-alt"}`}>
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={option.value}
                      checked={selected}
                      onChange={() => {
                        setPaymentMethod(option.value);
                        setPaymentError("");
                      }}
                      className="mt-1 size-4 accent-accent"
                    />
                    <span>
                      <span className="block font-semibold">{option.title}</span>
                      <span className="mt-1 block text-sm leading-6 text-text-muted">{option.description}</span>
                    </span>
                  </label>
                );
              })}
            </fieldset>

            <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
              <button type="button" onClick={() => setStep(3)} className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt">Back to add-ons</button>
              <button type="button" onClick={continueFromPayment} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-btn-text hover:opacity-90">Continue to review</button>
            </div>
          </section>
        ) : (
          <BookingReviewStep
            quote={priceQuote}
            terms={currentTerms}
            bookingStopped={Boolean(bookingStopNotice)}
            acceptedTermsVersionId={acceptedTermsVersionId}
            onAcceptTerms={setAcceptedTermsVersionId}
            paymentMethod={paymentMethod}
            carName={selectedCar?.name ?? ""}
            pickupLocationName={selectedPickup?.name ?? ""}
            dropLocationName={selectedDrop?.name ?? ""}
            pickupDateTime={`${pickupDate} ${pickupTime}`}
            returnDateTime={`${dropDate} ${dropTime}`}
            onBack={() => setStep(4)}
            onSubmit={() => void submitBooking()}
            submitting={bookingSubmitting}
            submissionError={bookingSubmissionError}
            bookingRef={bookingRef}
            gpsCapture={gpsCapture}
            requestingLocation={requestingLocation}
            onRequestLocation={requestBookingLocation}
            onClearLocation={() => setGpsCapture(null)}
          />
        )}
      </div>
    </main>
  );
}
