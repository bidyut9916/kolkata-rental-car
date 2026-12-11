import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db/client";
import { bookingStops, carImages, cars, handoverPhotos, locations, reviewSummary, reviews, siteSettings, spots } from "@/lib/db/schema";

export const PUBLIC_CONTENT_TAG = "homepage-content";
export const PUBLIC_CARS_TAG = "public-cars";

export async function getHomepageContent() {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_CONTENT_TAG, PUBLIC_CARS_TAG, "public-locations", "public-reviews", "public-handovers", "public-spots", "public-settings");

  const [activeLocations, activeCars, reviewEntries, reviewSummaries, handovers, famousSpots, activeBookingStops, contactSettings] = await Promise.all([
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
    db.select({ startAt: bookingStops.startAt, endAt: bookingStops.endAt, reason: bookingStops.reason })
      .from(bookingStops).where(eq(bookingStops.isActive, true)).orderBy(asc(bookingStops.startAt)),
    db.select({ key: siteSettings.key, valueJson: siteSettings.valueJson }).from(siteSettings)
      .where(inArray(siteSettings.key, ["ceo_call_number", "ceo_whatsapp_number", "final_cta_heading", "final_cta_paragraph", "call_cta_label", "whatsapp_cta_label", "book_cta_label", "book_cta_href", "footer_description", "facebook_url", "instagram_url", "youtube_url", "handovers_enabled", "spots_enabled", "hero_image_url", "hero_heading", "hero_paragraph", "how_it_works_heading", "how_it_works_paragraph", "how_it_works_step_1", "how_it_works_step_2", "how_it_works_step_3", "how_it_works_step_4"])),
  ]);

  const handoverSectionSetting = contactSettings.find((setting) => setting.key === "handovers_enabled")?.valueJson;
  const spotsSectionSetting = contactSettings.find((setting) => setting.key === "spots_enabled")?.valueJson;
  const readText = (key: string, fallback: string) => {
    const value = contactSettings.find((setting) => setting.key === key)?.valueJson;
    return typeof value === "string" ? value : fallback;
  };
  const defaultSteps = [
    { title: "Choose your car", description: "Pick the car that suits your plans and travel dates." },
    { title: "Verify once", description: "Complete your identity check before your first rental." },
    { title: "Contact on pickup day", description: "We’ll confirm the pickup details with you on the day." },
    { title: "Collect or get it delivered", description: "Pick up your car or arrange delivery at a Kolkata location." },
  ];
  const howItWorksSteps = defaultSteps.map((fallback, index) => {
    const value = contactSettings.find((setting) => setting.key === `how_it_works_step_${index + 1}`)?.valueJson;
    if (typeof value !== "object" || value === null || Array.isArray(value)) return fallback;
    const step = value as Record<string, unknown>;
    return {
      title: typeof step.title === "string" ? step.title : fallback.title,
      description: typeof step.description === "string" ? step.description : fallback.description,
    };
  });

  return {
    activeLocations,
    activeCars,
    reviewEntries,
    reviewSettings: reviewSummaries[0] ?? null,
    handovers,
    handoverSectionEnabled: typeof handoverSectionSetting === "boolean" ? handoverSectionSetting : true,
    famousSpots,
    famousSpotsEnabled: typeof spotsSectionSetting === "boolean" ? spotsSectionSetting : true,
    activeBookingStops,
    heroContent: {
      imageUrl: readText("hero_image_url", "/images/Kolkata_-City-of-Joy-Collage.webp"),
      heading: readText("hero_heading", "Rent a car in Kolkata"),
      paragraph: readText("hero_paragraph", "Explore the City of Joy at your own pace with a car that fits your trip."),
    },
    howItWorks: {
      heading: readText("how_it_works_heading", "How it works"),
      paragraph: readText("how_it_works_paragraph", "A straightforward way to get on the road and explore Kolkata."),
      steps: howItWorksSteps,
    },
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
