import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { calculatePrice } from "@/lib/pricing";
import { db } from "@/lib/db/client";
import { addons, cars, locations, pricingSettings } from "@/lib/db/schema";

const requestSchema = z.object({
  carId: z.string().trim().min(1).max(128),
  startAt: z.number().int().safe().nonnegative(),
  endAt: z.number().int().safe().nonnegative(),
  pickupLocationId: z.string().trim().min(1).max(128),
  dropLocationId: z.string().trim().min(1).max(128),
  addonIds: z.array(z.string().trim().min(1).max(128)).max(20).default([]),
}).strict()
  .refine((input) => input.endAt > input.startAt, {
    message: "End time must be after start time",
    path: ["endAt"],
  })
  .refine((input) => new Set(input.addonIds).size === input.addonIds.length, {
    message: "An add-on can only be selected once",
    path: ["addonIds"],
  });

const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400, headers: noStoreHeaders });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide valid car, date, location, and add-on selections." }, { status: 400, headers: noStoreHeaders });
  }

  const { carId, startAt, endAt, pickupLocationId, dropLocationId, addonIds } = parsed.data;
  if (startAt <= Date.now()) {
    return NextResponse.json({ error: "Pickup time must be in the future." }, { status: 400, headers: noStoreHeaders });
  }

  try {
    const [car, pickupLocation, dropLocation, settings] = await Promise.all([
      db.select({ id: cars.id, dailyRate: cars.dailyRate }).from(cars).where(and(
        eq(cars.id, carId), eq(cars.isActive, true), eq(cars.isArchived, false),
      )).limit(1).then((rows) => rows[0]),
      db.select({ id: locations.id, charge: locations.charge, isFree: locations.isFree }).from(locations).where(and(
        eq(locations.id, pickupLocationId), eq(locations.isActive, true),
      )).limit(1).then((rows) => rows[0]),
      db.select({ id: locations.id, charge: locations.charge, isFree: locations.isFree }).from(locations).where(and(
        eq(locations.id, dropLocationId), eq(locations.isActive, true),
      )).limit(1).then((rows) => rows[0]),
      db.select({
        extraHourRate: pricingSettings.extraHourRate,
        extraHourCapRule: pricingSettings.extraHourCapRule,
        minRentalHours: pricingSettings.minRentalHours,
      }).from(pricingSettings).limit(1).then((rows) => rows[0]),
    ]);

    if (!car) return NextResponse.json({ error: "Car is unavailable." }, { status: 404, headers: noStoreHeaders });
    if (!pickupLocation || !dropLocation) {
      return NextResponse.json({ error: "Pickup or drop-off location is unavailable." }, { status: 400, headers: noStoreHeaders });
    }

    const selectedAddons = addonIds.length === 0
      ? []
      : await db.select({ id: addons.id, name: addons.name, price: addons.price }).from(addons).where(and(
        inArray(addons.id, addonIds), eq(addons.isEnabled, true),
      ));
    if (selectedAddons.length !== addonIds.length) {
      return NextResponse.json({ error: "One or more selected add-ons are unavailable." }, { status: 400, headers: noStoreHeaders });
    }

    const price = calculatePrice({
      startAt,
      endAt,
      dailyRate: car.dailyRate,
      extraHourRate: settings?.extraHourRate ?? 0,
      extraHourCapRule: settings?.extraHourCapRule === "uncapped" ? "uncapped" : "daily_rate",
      minRentalHours: settings?.minRentalHours ?? 24,
      pickupLocation,
      dropLocation,
      selectedAddons,
      discountAmount: 0,
    });

    return NextResponse.json({ price }, { headers: noStoreHeaders });
  } catch (error) {
    if (error instanceof RangeError) {
      return NextResponse.json({ error: error.message }, { status: 422, headers: noStoreHeaders });
    }
    return NextResponse.json({ error: "Unable to calculate a quote right now." }, { status: 500, headers: noStoreHeaders });
  }
}
