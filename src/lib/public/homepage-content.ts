import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db/client";
import { carImages, cars, handoverPhotos, locations, reviewSummary, reviews, siteSettings, spots } from "@/lib/db/schema";

export const PUBLIC_CONTENT_TAG = "homepage-content";
export const PUBLIC_CARS_TAG = "public-cars";

export async function getHomepageContent() {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_CONTENT_TAG, PUBLIC_CARS_TAG, "public-locations", "public-reviews", "public-handovers", "public-spots", "public-settings");

  const [activeLocations, activeCars, reviewEntries, reviewSummaries, handovers, famousSpots, contactSettings] = await Promise.all([
    db.select({
      id: locations.id, name: locations.name, address: locations.address,
      imageUrl: locations.imageUrl, isFree: locations.isFree, charge: locations.charge, mapsUrl: locations.mapsUrl,
    }).from(locations).where(eq(locations.isActive, true)).orderBy(asc(locations.sortOrder), asc(locations.name)),
    db.select({
      id: cars.id, slug: cars.slug, name: cars.name, brand: cars.brand, model: cars.model,
      mainImageUrl: cars.mainImageUrl, dailyRate: cars.dailyRate, mileageKmpl: cars.mileageKmpl,
      fuelType: cars.fuelType, transmission: cars.transmission, seats: cars.seats, bodyType: cars.bodyType,
    }).from(cars).where(and(eq(cars.isActive, true), eq(cars.isArchived, false))).orderBy(asc(cars.displayOrder), asc(cars.name)),
    db.select({
      id: reviews.id, name: reviews.name, avatarUrl: reviews.avatarUrl, rating: reviews.rating,
      text: reviews.text, reviewDate: reviews.reviewDate, rentedCar: reviews.rentedCar, googleUrl: reviews.googleUrl,
    }).from(reviews).where(eq(reviews.isEnabled, true)).orderBy(asc(reviews.sortOrder), desc(reviews.reviewDate)),
    db.select().from(reviewSummary).limit(1),
    db.select({
      id: handoverPhotos.id, customerName: handoverPhotos.customerName, carName: handoverPhotos.carName,
      customerPhotoUrl: handoverPhotos.customerPhotoUrl, carPhotoUrl: handoverPhotos.carPhotoUrl,
      caption: handoverPhotos.caption,
    }).from(handoverPhotos).where(and(
      eq(handoverPhotos.isEnabled, true),
      eq(handoverPhotos.permissionConfirmed, true),
    )).orderBy(asc(handoverPhotos.sortOrder)),
    db.select({
      id: spots.id, name: spots.name, imageUrl: spots.imageUrl, description: spots.description,
      fromLabel: spots.fromLabel, toLabel: spots.toLabel, distanceKm: spots.distanceKm, mapsUrl: spots.mapsUrl,
    }).from(spots).where(eq(spots.isEnabled, true)).orderBy(asc(spots.sortOrder), asc(spots.name)),
    db.select({ key: siteSettings.key, valueJson: siteSettings.valueJson }).from(siteSettings)
      .where(inArray(siteSettings.key, ["ceo_call_number", "ceo_whatsapp_number", "final_cta_paragraph", "facebook_url", "instagram_url", "youtube_url"])),
  ]);

  return {
    activeLocations,
    activeCars,
    reviewEntries,
    reviewSettings: reviewSummaries[0] ?? null,
    handovers,
    famousSpots,
    contactSettings,
  };
}

export async function getPublicCarDetails(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_CARS_TAG);

  const [car] = await db.select().from(cars).where(and(
    eq(cars.slug, slug),
    eq(cars.isActive, true),
    eq(cars.isArchived, false),
  )).limit(1);
  if (!car) return null;

  const galleryImages = await db.select({ url: carImages.url, sortOrder: carImages.sortOrder })
    .from(carImages).where(eq(carImages.carId, car.id)).orderBy(asc(carImages.sortOrder));
  return { car, galleryImages };
}
