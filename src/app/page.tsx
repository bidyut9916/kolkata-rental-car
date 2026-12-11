import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { and, gt, inArray, isNull, lt, or } from "drizzle-orm";
import { connection } from "next/server";
import { CarFront, ExternalLink, KeyRound, MapPin, MessageCircle, Phone, ShieldCheck } from "lucide-react";
import { BookingWidget } from "@/components/public/booking-widget";
import { SiteHeader } from "@/components/public/site-header";
import { db } from "@/lib/db/client";
import { bookings, serviceBlocks } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { getHomepageContent } from "@/lib/public/homepage-content";

function kolkataToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function kolkataTomorrow() {
  const [year, month, day] = kolkataToday().split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + 1)).toISOString().slice(0, 10);
}

function kolkataDayWindow() {
  const [year, month, day] = kolkataToday().split("-").map(Number);
  const startAt = Date.UTC(year!, month! - 1, day!) - 330 * 60 * 1000;
  return { startAt, endAt: startAt + 24 * 60 * 60 * 1000 };
}

function currentEpoch() {
  return Date.now();
}

function safeMapsHref(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function settingText(settings: { key: string; valueJson: unknown }[], key: string) {
  const setting = settings.find((item) => item.key === key)?.valueJson;
  return typeof setting === "string" ? setting.trim() : "";
}

function phoneLinks(value: string) {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!/^\+?[\d\s().-]+$/.test(trimmed)) return null;
  if (digits.length === 10) return { tel: `+91${digits}`, whatsapp: `91${digits}` };
  if (digits.length === 11 && digits.startsWith("0")) return { tel: `+91${digits.slice(1)}`, whatsapp: `91${digits.slice(1)}` };
  if (digits.length === 12 && digits.startsWith("91")) return { tel: `+${digits}`, whatsapp: digits };
  if (digits.length >= 8 && digits.length <= 15 && trimmed.startsWith("+")) return { tel: `+${digits}`, whatsapp: digits };
  return null;
}

export default function Home() {
  return <Suspense fallback={<main className="min-h-screen bg-bg" aria-busy="true"><p className="sr-only">Loading the car rental homepage</p></main>}><HomepageContent /></Suspense>;
}

async function HomepageContent() {
  const content = await getHomepageContent();
  const { activeLocations, activeCars, reviewEntries, reviewSettings, handovers, famousSpots, contactSettings } = content;
  await connection();
  const now = currentEpoch();
  const today = kolkataDayWindow();
  const [activeBookings, activeServiceBlocks] = await Promise.all([
    db.select({ carId: bookings.carId }).from(bookings).where(and(
      inArray(bookings.status, ["pending", "awaiting_verification", "awaiting_payment", "confirmed", "vehicle_handed_over", "ongoing"]),
      lt(bookings.startAt, today.endAt), gt(bookings.endAt, today.startAt),
    )),
    db.select({ carId: serviceBlocks.carId, endAt: serviceBlocks.endAt }).from(serviceBlocks).where(and(
      inArray(serviceBlocks.status, ["scheduled", "active"]),
      lt(serviceBlocks.startAt, now), gt(serviceBlocks.endAt, now),
      or(isNull(serviceBlocks.endedEarlyAt), gt(serviceBlocks.endedEarlyAt, now)),
    )),
  ]);

  const bookedCarIds = new Set(activeBookings.map(({ carId }) => carId));
  const serviceByCar = new Map<string, { carId: string; endAt: number }>();
  for (const block of activeServiceBlocks) {
    const current = serviceByCar.get(block.carId);
    if (!current || block.endAt > current.endAt) serviceByCar.set(block.carId, block);
  }
  const computedRating = reviewEntries.length ? reviewEntries.reduce((sum, review) => sum + review.rating, 0) / reviewEntries.length : 0;
  const averageRating = reviewSettings?.mode === "manual" ? reviewSettings.avgRating : computedRating;
  const reviewCount = reviewSettings?.mode === "manual" ? reviewSettings.reviewCount : reviewEntries.length;
  const hasReviews = reviewCount > 0 || reviewEntries.length > 0;
  const writeReviewHref = safeMapsHref(reviewSettings?.writeReviewUrl ?? null);
  const readAllHref = safeMapsHref(reviewSettings?.readAllUrl ?? null);
  const callNumber = phoneLinks(settingText(contactSettings, "ceo_call_number"));
  const whatsappNumber = phoneLinks(settingText(contactSettings, "ceo_whatsapp_number"));
  const finalCtaParagraph = settingText(contactSettings, "final_cta_paragraph") || "Choose a car, pick your dates, and explore Kolkata at your own pace.";
  const socialLinks = [
    { label: "Instagram", href: safeMapsHref(settingText(contactSettings, "instagram_url")) },
    { label: "Facebook", href: safeMapsHref(settingText(contactSettings, "facebook_url")) },
    { label: "YouTube", href: safeMapsHref(settingText(contactSettings, "youtube_url")) },
  ].filter((link): link is { label: string; href: string } => Boolean(link.href));
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "AutoRental",
    name: "Kolkata Car Rental",
    url: env.NEXT_PUBLIC_APP_URL,
    image: `${env.NEXT_PUBLIC_APP_URL}/images/Kolkata_-City-of-Joy-Collage.webp`,
    description: "Self-drive car rentals for exploring Kolkata and nearby destinations.",
    address: { "@type": "PostalAddress", addressLocality: "Kolkata", addressRegion: "West Bengal", addressCountry: "IN" },
    areaServed: { "@type": "City", name: "Kolkata" },
  };

  return (
    <main className="min-h-screen bg-bg pb-20 text-text lg:pb-0">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      <SiteHeader />

      <section className="relative" aria-label="Kolkata car rental booking">
        <h1 className="sr-only">Rent a car in Kolkata</h1>
        <Image
          src="/images/Kolkata_-City-of-Joy-Collage.webp"
          alt="Kolkata collage featuring the city's landmarks, food, culture and yellow taxi"
          width={1672}
          height={940}
          priority
          sizes="100vw"
          className="block h-auto w-full"
        />
        <div className="mx-auto w-full max-w-7xl px-4 pb-6 pt-4 sm:px-6 lg:absolute lg:inset-y-0 lg:left-1/2 lg:flex lg:-translate-x-1/2 lg:items-end lg:justify-end lg:px-8 lg:py-5">
          <div className="w-full lg:pointer-events-auto lg:w-[27rem] lg:max-h-full lg:overflow-y-auto">
            <BookingWidget locations={activeLocations} cars={activeCars} minDate={kolkataTomorrow()} />
          </div>
        </div>
      </section>

      <section id="cars" className="mx-auto w-full max-w-7xl scroll-mt-6 px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Our fleet</p><h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Choose a car for your trip</h2></div>
          <p className="max-w-lg text-base leading-7 text-text-muted">Browse the cars available for your Kolkata journey.</p>
        </div>

        {activeCars.length === 0 ? <div className="mt-7 rounded-2xl border border-border bg-bg-alt px-5 py-12 text-center"><p className="text-lg font-semibold">Our cars are being updated.</p><p className="mt-2 text-text-muted">Please check back soon.</p></div> :
          <ul className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
            {activeCars.map((car) => <li key={car.id}>
              <article className="h-full overflow-hidden rounded-2xl border border-border bg-bg transition-shadow hover:shadow-md">
                <div className="relative aspect-[16/10] bg-bg-alt">
                  <Image src={car.mainImageUrl} alt={`${car.brand} ${car.model}`} fill sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, (max-width: 1439px) 33vw, 400px" unoptimized className="object-contain p-4 sm:p-6" />
                </div>
                {(() => {
                  const service = serviceByCar.get(car.id);
                  const availability = service
                    ? { label: `Under service · available after ${Math.max(1, Math.ceil((service.endAt - now) / 86_400_000))} ${Math.max(1, Math.ceil((service.endAt - now) / 86_400_000)) === 1 ? "day" : "days"}`, unavailable: true }
                    : bookedCarIds.has(car.id) ? { label: "Booked today", unavailable: true } : { label: "Available today", unavailable: false };
                  const bookingHref = `/book?carId=${encodeURIComponent(car.id)}`;
                  return <div className="p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">{car.brand}</p><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${availability.unavailable ? "bg-accent/10 text-accent" : "bg-bg-alt text-text"}`}>{availability.label}</span></div>
                    <h3 className="mt-1 text-xl font-bold">{car.name}</h3>
                    <p className="mt-2 text-lg font-bold">₹{car.dailyRate.toLocaleString("en-IN")} <span className="text-sm font-medium text-text-muted">/ day</span></p>
                    <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-border pt-4 text-sm text-text-muted">
                      <li>{car.seats} seats</li><li>{car.transmission}</li><li>{car.fuelType}</li><li>{car.mileageKmpl ? `${car.mileageKmpl} kmpl` : "Mileage varies"}</li>
                    </ul>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full border border-border px-2.5 py-1 text-xs font-semibold">{car.bodyType}</span>
                      <div className="flex gap-2">
                        <a href={`/cars/${encodeURIComponent(car.slug)}`} aria-label={`Details for ${car.name}`} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-3 text-sm font-semibold hover:bg-bg-alt">Details</a>
                        <a href={bookingHref} aria-label={`${availability.unavailable ? "Choose dates for" : "Book"} ${car.name}`} className={`inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold ${availability.unavailable ? "border border-border text-text hover:bg-bg-alt" : "bg-accent text-btn-text hover:opacity-90"}`}>
                          {availability.unavailable ? "Choose dates" : "Book now"}
                        </a>
                      </div>
                    </div>
                  </div>;
                })()}
              </article>
            </li>)}
          </ul>}
      </section>

      <section id="how-it-works" className="scroll-mt-6 bg-bg-alt py-12 sm:py-16 lg:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Simple from start to finish</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">How it works</h2>
            <p className="mt-3 text-base leading-7 text-text-muted">A straightforward way to get on the road and explore Kolkata.</p>
          </div>

          <ol className="mt-8 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:mt-10 lg:grid-cols-4">
            {[
              { icon: CarFront, title: "Choose your car", description: "Pick the car that suits your plans and travel dates." },
              { icon: ShieldCheck, title: "Verify once", description: "Complete your identity check before your first rental." },
              { icon: Phone, title: "Contact on pickup day", description: "We’ll confirm the pickup details with you on the day." },
              { icon: KeyRound, title: "Collect or get it delivered", description: "Pick up your car or arrange delivery at a Kolkata location." },
            ].map(({ icon: Icon, title, description }, index) => (
              <li key={title} className="rounded-2xl border border-border bg-bg p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-bg-alt text-accent"><Icon size={22} aria-hidden="true" /></span>
                  <span className="text-sm font-semibold text-text-muted">0{index + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-text-muted">{description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="locations" className="scroll-mt-6 py-12 sm:py-16 lg:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Convenient handovers</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Pickup from anywhere in Kolkata</h2>
            <p className="mt-3 text-base leading-7 text-text-muted">Choose a pickup point that works for your trip. Any delivery charge is shown upfront.</p>
          </div>

          {activeLocations.length === 0 ? <div className="mt-8 rounded-2xl border border-border bg-bg-alt px-5 py-10 text-center text-text-muted">Pickup locations will be listed here soon.</div> :
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
              {activeLocations.map((location) => {
                const mapsHref = safeMapsHref(location.mapsUrl);
                return <li key={location.id}>
                  <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-bg">
                    {location.imageUrl ? <div className="relative aspect-[16/9] bg-bg-alt">
                      <Image src={location.imageUrl} alt={`${location.name} pickup point`} fill sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw" unoptimized className="object-cover" />
                    </div> : <div className="flex aspect-[16/9] items-center justify-center bg-bg-alt" aria-hidden="true"><MapPin size={34} className="text-accent" /></div>}
                    <div className="flex flex-1 flex-col p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-lg font-bold leading-6">{location.name}</h3>
                        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${location.isFree ? "bg-bg-alt text-text" : "bg-accent/10 text-accent"}`}>
                          {location.isFree ? "Free pickup" : `₹${location.charge.toLocaleString("en-IN")} pickup charge`}
                        </span>
                      </div>
                      <p className="mt-2 flex-1 text-sm leading-6 text-text-muted">{location.address}</p>
                      {mapsHref && <a href={mapsHref} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-accent hover:underline">
                        <MapPin size={16} aria-hidden="true" /> View on Google Maps <ExternalLink size={14} aria-hidden="true" />
                      </a>}
                    </div>
                  </article>
                </li>;
              })}
            </ul>}
        </div>
      </section>

      <section id="reviews" className="scroll-mt-6 bg-bg-alt py-12 sm:py-16 lg:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Google reviews</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{hasReviews ? `Rated ${averageRating.toFixed(1)} on Google by real travellers` : "Reviews from our travellers"}</h2>
            <p className="mt-3 text-base leading-7 text-text-muted">See what customers say about travelling around Kolkata with us.</p>
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(16rem,0.75fr)_minmax(0,2fr)] lg:items-start">
            <article className="rounded-2xl border border-border bg-bg p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-xl border border-border text-lg font-bold">G</span>
                <span className="font-semibold">Google reviews</span>
              </div>
              {hasReviews ? <>
                <p className="mt-5 text-4xl font-bold">{averageRating.toFixed(1)} <span className="text-lg font-medium text-text-muted">/ 5</span></p>
                <div aria-label={`${averageRating.toFixed(1)} out of 5 stars`} className="mt-2 flex text-xl leading-none text-accent">{Array.from({ length: 5 }, (_, index) => <span key={index} aria-hidden="true">{index < Math.round(averageRating) ? "★" : "☆"}</span>)}</div>
                <p className="mt-3 text-sm text-text-muted">Based on {reviewCount.toLocaleString("en-IN")} Google {reviewCount === 1 ? "review" : "reviews"}</p>
              </> : <p className="mt-5 text-sm leading-6 text-text-muted">Our Google reviews will be shared here as soon as they’re ready.</p>}
              <div className="mt-5 flex flex-col gap-2 sm:flex-row lg:flex-col">
                {writeReviewHref && <a href={writeReviewHref} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-4 text-sm font-semibold text-btn-text hover:opacity-90">Write a review</a>}
                {readAllHref && <a href={readAllHref} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Read all reviews ↗</a>}
              </div>
            </article>

            {reviewEntries.length === 0 ? <div className="rounded-2xl border border-border bg-bg px-5 py-12 text-center sm:px-8">
              <p className="text-lg font-semibold">Customer reviews will appear here.</p>
              <p className="mt-2 text-sm leading-6 text-text-muted">We’ll share feedback from real travellers as it comes in.</p>
            </div> : <ul aria-label="Customer reviews" className="grid auto-cols-[minmax(17rem,24rem)] grid-flow-col gap-4 overflow-x-auto pb-4">
              {reviewEntries.map((review) => {
                const initials = review.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("");
                const avatarHref = safeMapsHref(review.avatarUrl);
                const reviewHref = safeMapsHref(review.googleUrl);
                const reviewMonth = Number.isFinite(review.reviewDate)
                  ? new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(review.reviewDate))
                  : "";
                return <li key={review.id}>
                  <article className="flex h-full min-h-72 flex-col rounded-2xl border border-border bg-bg p-5">
                    <div className="flex items-center gap-3">
                      {avatarHref ? <Image src={avatarHref} alt={`${review.name} profile`} width={44} height={44} unoptimized className="size-11 rounded-full object-cover" /> : <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-bg-alt text-sm font-bold">{initials || "G"}</span>}
                      <div className="min-w-0 flex-1"><p className="truncate font-semibold">{review.name}</p><p className="mt-0.5 text-xs text-text-muted">{reviewMonth}</p></div>
                      {reviewHref && <a href={reviewHref} target="_blank" rel="noreferrer" aria-label={`View ${review.name}'s review on Google`} className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-text-muted hover:bg-bg-alt hover:text-text">G</a>}
                    </div>
                    <div aria-label={`${review.rating} out of 5 stars`} className="mt-4 flex text-lg leading-none text-accent">{Array.from({ length: 5 }, (_, index) => <span key={index} aria-hidden="true">{index < Math.round(review.rating) ? "★" : "☆"}</span>)}</div>
                    <p className="mt-3 line-clamp-5 flex-1 text-sm leading-6 text-text-muted">{review.text}</p>
                    {review.rentedCar && <p className="mt-4 inline-flex min-h-8 max-w-full items-center self-start truncate rounded-full bg-bg-alt px-3 text-xs font-semibold">Rented: {review.rentedCar}</p>}
                  </article>
                </li>;
              })}
            </ul>}
          </div>
        </div>
      </section>

      <section id="handovers" className="scroll-mt-6 py-12 sm:py-16 lg:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Good trips, happy handovers</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Smiles in every handover</h2>
            <p className="mt-3 text-base leading-7 text-text-muted">A few moments from customers setting off on their Kolkata journeys.</p>
          </div>

          {handovers.length === 0 ? <div className="mt-8 rounded-2xl border border-border bg-bg-alt px-5 py-10 text-center">
            <p className="text-lg font-semibold">Handover moments will be shared here soon.</p>
          </div> : <ul className="mt-8 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
            {handovers.map((handover) => <li key={handover.id}>
              <article className="h-full overflow-hidden rounded-2xl border border-border bg-bg">
                <div className="grid grid-cols-2 gap-1 bg-bg-alt">
                  <div className="relative aspect-[4/3]">
                    <Image src={handover.customerPhotoUrl} alt={`${handover.customerName} at a car handover`} fill sizes="(max-width: 639px) 50vw, (max-width: 1023px) 25vw, 17vw" unoptimized className="object-cover" />
                  </div>
                  <div className="relative aspect-[4/3]">
                    <Image src={handover.carPhotoUrl} alt={`${handover.carName} at handover`} fill sizes="(max-width: 639px) 50vw, (max-width: 1023px) 25vw, 17vw" unoptimized className="object-cover" />
                  </div>
                </div>
                <div className="p-4 sm:p-5">
                  <h3 className="font-bold">{handover.customerName} · {handover.carName}</h3>
                  {handover.caption && <p className="mt-2 text-sm leading-6 text-text-muted">{handover.caption}</p>}
                </div>
              </article>
            </li>)}
          </ul>}
        </div>
      </section>

      <section id="spots" className="scroll-mt-6 bg-bg-alt py-12 sm:py-16 lg:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Plan a day out</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Famous spots in Kolkata</h2>
            <p className="mt-3 text-base leading-7 text-text-muted">Explore the city’s landmarks and neighbourhoods at your own pace.</p>
          </div>

          {famousSpots.length === 0 ? <div className="mt-8 rounded-2xl border border-border bg-bg px-5 py-10 text-center">
            <p className="text-lg font-semibold">Kolkata destinations will be added soon.</p>
          </div> : <ul className="mt-8 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
            {famousSpots.map((spot) => {
              const mapsHref = safeMapsHref(spot.mapsUrl);
              return <li key={spot.id}>
                <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-bg">
                  <div className="relative aspect-[16/10] bg-bg-alt">
                    <Image src={spot.imageUrl} alt={spot.name} fill sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw" unoptimized className="object-cover" />
                  </div>
                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                    <h3 className="text-lg font-bold">{spot.name}</h3>
                    <p className="mt-2 flex-1 text-sm leading-6 text-text-muted">{spot.description}</p>
                    <p className="mt-4 rounded-xl bg-bg-alt px-3 py-2 text-sm font-medium">
                      {spot.fromLabel} <span aria-hidden="true">→</span> {spot.toLabel}{spot.distanceKm !== null ? ` · ${spot.distanceKm} km` : ""}
                    </p>
                    {mapsHref && <a href={mapsHref} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-accent hover:underline">
                      <MapPin size={16} aria-hidden="true" /> View route on Google Maps <ExternalLink size={14} aria-hidden="true" />
                    </a>}
                  </div>
                </article>
              </li>;
            })}
          </ul>}
        </div>
      </section>

      <section id="contact" className="scroll-mt-6 py-12 sm:py-16 lg:py-20">
        <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Your next Kolkata drive</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Ready to explore Kolkata on your own time?</h2>
            <p className="mt-3 text-base leading-7 text-text-muted">{finalCtaParagraph}</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
            {callNumber ? <a href={`tel:${callNumber.tel}`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt"><Phone size={17} aria-hidden="true" />Call CEO</a> : <span aria-disabled="true" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border px-5 text-sm font-semibold text-text-muted"><Phone size={17} aria-hidden="true" />Call CEO · Coming soon</span>}
            {whatsappNumber ? <a href={`https://wa.me/${whatsappNumber.whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt"><MessageCircle size={17} aria-hidden="true" />WhatsApp CEO</a> : <span aria-disabled="true" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border px-5 text-sm font-semibold text-text-muted"><MessageCircle size={17} aria-hidden="true" />WhatsApp CEO · Coming soon</span>}
            <a href="/book" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-btn-text hover:opacity-90"><CarFront size={17} aria-hidden="true" />Book a car</a>
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-bg-alt">
        <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.3fr_1fr_1fr_1fr] lg:gap-10 lg:px-8 lg:py-12">
          <div>
            <Link href="/" className="inline-flex min-h-11 items-center font-bold">Kolkata Car Rental</Link>
            <p className="mt-2 max-w-xs text-sm leading-6 text-text-muted">Self-drive cars for exploring Kolkata on your own time.</p>
          </div>

          <nav aria-label="Footer quick links">
            <h2 className="font-semibold">Explore</h2>
            <ul className="mt-2 space-y-1">
              {[
                { label: "Our cars", href: "/#cars" },
                { label: "How it works", href: "/#how-it-works" },
                { label: "Pickup locations", href: "/#locations" },
                { label: "Google reviews", href: "/#reviews" },
                { label: "Kolkata spots", href: "/#spots" },
              ].map((link) => <li key={link.href}><Link href={link.href} className="inline-flex min-h-11 items-center text-sm text-text-muted hover:text-text">{link.label}</Link></li>)}
            </ul>
          </nav>

          <div>
            <h2 className="font-semibold">Contact</h2>
            <ul className="mt-2 space-y-1">
              {callNumber && <li><a href={`tel:${callNumber.tel}`} className="inline-flex min-h-11 items-center gap-2 text-sm text-text-muted hover:text-text"><Phone size={15} aria-hidden="true" /> Call CEO</a></li>}
              {whatsappNumber && <li><a href={`https://wa.me/${whatsappNumber.whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm text-text-muted hover:text-text"><MessageCircle size={15} aria-hidden="true" /> WhatsApp</a></li>}
              {!callNumber && !whatsappNumber && <li><span className="inline-flex min-h-11 items-center text-sm text-text-muted">Contact details coming soon</span></li>}
            </ul>
            {socialLinks.length > 0 && <div className="mt-3"><h3 className="text-sm font-semibold">Follow us</h3><ul className="mt-1 flex flex-wrap gap-x-4">{socialLinks.map((link) => <li key={link.label}><a href={link.href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm text-text-muted hover:text-text">{link.label}</a></li>)}</ul></div>}
          </div>

          <div>
            <h2 className="font-semibold">Information</h2>
            <ul className="mt-2 space-y-1">
              <li><Link href="/terms" className="inline-flex min-h-11 items-center text-sm text-text-muted hover:text-text">Terms and conditions</Link></li>
              <li><Link href="/privacy" className="inline-flex min-h-11 items-center text-sm text-text-muted hover:text-text">Privacy policy</Link></li>
              <li><Link href="/admin/login" className="inline-flex min-h-11 items-center font-semibold text-sm text-text hover:text-accent">Admin Login</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-border px-4 py-4 text-center text-xs text-text-muted sm:px-6 lg:px-8">
          <p>© {kolkataToday().slice(0, 4)} Kolkata Car Rental</p>
        </div>
      </footer>

      <div data-testid="mobile-book-bar" className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg p-3 sm:hidden">
        <a href="#booking-widget" className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-btn-text">Book now</a>
      </div>
    </main>
  );
}
