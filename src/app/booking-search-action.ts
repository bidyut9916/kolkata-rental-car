"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { cars, locations } from "@/lib/db/schema";

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.").refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}, "Enter a valid date.");

const searchSchema = z.object({
  locationId: z.string().uuid("Choose a pickup location."),
  pickupDate: dateOnly,
  dropDate: dateOnly,
  carId: z.union([z.literal(""), z.string().uuid("Choose a valid car.")]),
});

export type BookingSearchState = {
  error: string;
  fieldErrors: Partial<Record<"locationId" | "pickupDate" | "dropDate" | "carId", string>>;
};

const initialState: BookingSearchState = { error: "", fieldErrors: {} };

function kolkataDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export async function submitBookingSearch(_previousState: BookingSearchState = initialState, formData: FormData): Promise<BookingSearchState> {
  void _previousState;
  const parsed = searchSchema.safeParse({
    locationId: formData.get("locationId"),
    pickupDate: formData.get("pickupDate"),
    dropDate: formData.get("dropDate"),
    carId: formData.get("carId") ?? "",
  });

  if (!parsed.success) {
    const fieldErrors: BookingSearchState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && field in { locationId: 1, pickupDate: 1, dropDate: 1, carId: 1 }) {
        fieldErrors[field as keyof BookingSearchState["fieldErrors"]] ??= issue.message;
      }
    }
    return { error: "Check your trip details and try again.", fieldErrors };
  }

  const search = parsed.data;
  const today = kolkataDate();
  const fieldErrors: BookingSearchState["fieldErrors"] = {};
  if (search.pickupDate <= today) fieldErrors.pickupDate = "Pickup date must be in the future.";
  if (search.dropDate <= search.pickupDate) fieldErrors.dropDate = "Drop date must be after the pickup date.";
  if (Object.keys(fieldErrors).length) return { error: "Check your trip dates and try again.", fieldErrors };

  const [location] = await db.select({ id: locations.id }).from(locations)
    .where(and(eq(locations.id, search.locationId), eq(locations.isActive, true))).limit(1);
  if (!location) return { error: "That pickup location is no longer available. Choose another location.", fieldErrors: { locationId: "Choose an active pickup location." } };

  if (search.carId) {
    const [car] = await db.select({ id: cars.id }).from(cars)
      .where(and(eq(cars.id, search.carId), eq(cars.isActive, true), eq(cars.isArchived, false))).limit(1);
    if (!car) return { error: "That car is no longer available. Choose another car or leave it as Not sure yet.", fieldErrors: { carId: "Choose an active car." } };
  }

  const params = new URLSearchParams({ locationId: search.locationId, pickupDate: search.pickupDate, dropDate: search.dropDate });
  if (search.carId) params.set("carId", search.carId);
  redirect(`/book?${params.toString()}`);
}
