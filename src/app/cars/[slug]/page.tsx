import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { SiteHeader } from "@/components/public/site-header";
import { getPublicCarDetails } from "@/lib/public/homepage-content";

const slugSchema = z.string().min(3).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
type CarPageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: CarPageProps): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const parsedSlug = slugSchema.safeParse(rawSlug);
  if (!parsedSlug.success) return { title: "Car not found", robots: { index: false, follow: false } };
  const details = await getPublicCarDetails(parsedSlug.data);
  if (!details) return { title: "Car not found", robots: { index: false, follow: false } };

  const { car } = details;
  return {
    title: `${car.name} Self-Drive Car Rental`,
    description: car.description.slice(0, 160),
    alternates: { canonical: `/cars/${car.slug}` },
    openGraph: { type: "website", title: `${car.name} | Kolkata Car Rental`, description: car.description, images: [{ url: car.mainImageUrl, alt: `${car.brand} ${car.model}` }] },
    twitter: { card: "summary_large_image", title: `${car.name} | Kolkata Car Rental`, description: car.description, images: [car.mainImageUrl] },
  };
}

export default function CarDetailsPage({ params }: CarPageProps) {
  return <Suspense fallback={<main className="min-h-screen bg-bg" aria-busy="true"><p className="sr-only">Loading car details</p></main>}><CarDetailsContent params={params} /></Suspense>;
}

async function CarDetailsContent({ params }: CarPageProps) {
  await connection();
  const { slug: rawSlug } = await params;
  const slugResult = slugSchema.safeParse(rawSlug);
  if (!slugResult.success) notFound();

  const details = await getPublicCarDetails(slugResult.data);
  if (!details) notFound();
  const { car, galleryImages } = details;
  const bookingHref = `/book?carId=${encodeURIComponent(car.id)}`;

  return (
    <main className="min-h-screen bg-bg pb-24 text-text lg:pb-0">
      <SiteHeader />
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-9 lg:px-8 lg:py-12">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-text-muted">
          <Link href="/#cars" className="min-h-11 inline-flex items-center hover:text-text">Our cars</Link>
          <span aria-hidden="true" className="px-2">/</span>
          <span className="font-medium text-text">{car.name}</span>
        </nav>

        <section className="grid gap-7 lg:grid-cols-2 lg:gap-10">
          <div className="space-y-4">
            <div className="relative aspect-[16/10] overflow-hidden rounded-3xl border border-border bg-bg-alt">
              <Image src={car.mainImageUrl} alt={`${car.brand} ${car.model}`} fill priority sizes="(max-width: 1023px) 100vw, 50vw" unoptimized className="object-contain p-5 sm:p-8" />
            </div>
            {galleryImages.length > 0 && <ul aria-label={`${car.name} additional photos`} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {galleryImages.map((image, index) => <li key={image.url} className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-border bg-bg-alt">
                <Image src={image.url} alt={`${car.name} photo ${index + 1}`} fill sizes="(max-width: 639px) 50vw, (max-width: 1023px) 33vw, 16vw" unoptimized className="object-cover" />
              </li>)}
            </ul>}
          </div>

          <div className="flex flex-col">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-text-muted">{car.brand}</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{car.name}</h1>
            <p className="mt-2 text-base text-text-muted">{car.model} · {car.bodyType}</p>

            <p className="mt-5 text-2xl font-bold">₹{car.dailyRate.toLocaleString("en-IN")} <span className="text-base font-medium text-text-muted">per day</span></p>

            <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-border bg-bg-alt p-4"><dt className="text-sm text-text-muted">Seats</dt><dd className="mt-1 font-semibold">{car.seats}</dd></div>
              <div className="rounded-2xl border border-border bg-bg-alt p-4"><dt className="text-sm text-text-muted">Transmission</dt><dd className="mt-1 font-semibold">{car.transmission}</dd></div>
              <div className="rounded-2xl border border-border bg-bg-alt p-4"><dt className="text-sm text-text-muted">Fuel</dt><dd className="mt-1 font-semibold">{car.fuelType}</dd></div>
              <div className="rounded-2xl border border-border bg-bg-alt p-4"><dt className="text-sm text-text-muted">Mileage</dt><dd className="mt-1 font-semibold">{car.mileageKmpl ? `${car.mileageKmpl} kmpl` : "Not specified"}</dd></div>
              <div className="rounded-2xl border border-border bg-bg-alt p-4"><dt className="text-sm text-text-muted">Air conditioning</dt><dd className="mt-1 font-semibold">{car.ac ? "Yes" : "No"}</dd></div>
              <div className="rounded-2xl border border-border bg-bg-alt p-4"><dt className="text-sm text-text-muted">Body type</dt><dd className="mt-1 font-semibold">{car.bodyType}</dd></div>
            </dl>

            <section className="mt-7" aria-labelledby="car-description-heading">
              <h2 id="car-description-heading" className="text-lg font-bold">About this car</h2>
              <p className="mt-2 whitespace-pre-line text-base leading-7 text-text-muted">{car.description}</p>
            </section>

            {car.featuresJson.length > 0 && <section className="mt-7" aria-labelledby="car-features-heading">
              <h2 id="car-features-heading" className="text-lg font-bold">Features</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {car.featuresJson.map((feature) => <li key={feature} className="flex min-h-11 items-center rounded-xl border border-border px-3 text-sm">{feature}</li>)}
              </ul>
            </section>}

            <div className="mt-8 hidden gap-3 sm:flex">
              <Link href={bookingHref} className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-btn-text hover:opacity-90">Book this car</Link>
              <Link href="/#cars" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt">Back to cars</Link>
            </div>
          </div>
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg p-3 sm:hidden">
        <Link href={bookingHref} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-btn-text">Book this car · ₹{car.dailyRate.toLocaleString("en-IN")}/day</Link>
      </div>
    </main>
  );
}
