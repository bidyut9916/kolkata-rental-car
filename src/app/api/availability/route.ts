import { and, eq, gt, inArray, lt, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkCarAvailability } from "@/lib/availability";
import { db } from "@/lib/db/client";
import { bookingStops, bookings, cars, pricingSettings, serviceBlocks } from "@/lib/db/schema";

const querySchema = z.object({
  carId: z.string().trim().min(1).max(128),
  startAt: z.coerce.number().int().safe().nonnegative(),
  endAt: z.coerce.number().int().safe().nonnegative(),
}).strict().refine(({ startAt, endAt }) => endAt > startAt, {
  message: "End time must be after start time",
  path: ["endAt"],
});

const activeBookingStatuses = [
  "pending",
  "awaiting_verification",
  "awaiting_payment",
  "confirmed",
  "vehicle_handed_over",
  "ongoing",
] as const;

const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    carId: params.get("carId"),
    startAt: params.get("startAt"),
    endAt: params.get("endAt"),
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide a carId and a valid startAt/endAt period." },
      { status: 400, headers: noStoreHeaders },
    );
  }

  const { carId, startAt, endAt } = parsed.data;
  const now = Date.now();
  if (startAt <= now) {
    return NextResponse.json(
      { error: "Pickup time must be in the future." },
      { status: 400, headers: noStoreHeaders },
    );
  }

  try {
    const [car] = await db.select({ id: cars.id, isActive: cars.isActive, isArchived: cars.isArchived })
      .from(cars).where(eq(cars.id, carId)).limit(1);
    if (!car) {
      return NextResponse.json({ error: "Car not found." }, { status: 404, headers: noStoreHeaders });
    }

    const [settings] = await db.select({ bufferHours: pricingSettings.bufferHours })
      .from(pricingSettings).limit(1);
    const bufferHours = settings?.bufferHours ?? 0;
    const bufferMs = bufferHours * 60 * 60 * 1000;
    const bookingStart = startAt - bufferMs;
    const bookingEnd = endAt + bufferMs;

    const [existingBookings, blocks, stops] = await Promise.all([
      db.select({
        startAt: bookings.startAt,
        endAt: bookings.endAt,
        status: bookings.status,
        holdExpiresAt: bookings.holdExpiresAt,
      }).from(bookings).where(and(
        eq(bookings.carId, carId),
        inArray(bookings.status, activeBookingStatuses),
        lt(bookings.startAt, bookingEnd),
        gt(bookings.endAt, bookingStart),
      )),
      db.select({
        startAt: serviceBlocks.startAt,
        endAt: serviceBlocks.endAt,
        status: serviceBlocks.status,
        endedEarlyAt: serviceBlocks.endedEarlyAt,
      }).from(serviceBlocks).where(and(
        eq(serviceBlocks.carId, carId),
        inArray(serviceBlocks.status, ["scheduled", "active"]),
        lt(serviceBlocks.startAt, endAt),
        gt(serviceBlocks.endAt, startAt),
      )),
      db.select({ startAt: bookingStops.startAt, endAt: bookingStops.endAt, isActive: bookingStops.isActive })
        .from(bookingStops).where(and(
          eq(bookingStops.isActive, true),
          or(
            and(lt(bookingStops.startAt, endAt), gt(bookingStops.endAt, startAt)),
            and(lt(bookingStops.startAt, now + 1), gt(bookingStops.endAt, now)),
          ),
        )),
    ]);

    const result = checkCarAvailability({
      requested: { startAt, endAt },
      now,
      car: { isActive: car.isActive, isArchived: car.isArchived },
      bufferHours,
      bookings: existingBookings,
      serviceBlocks: blocks,
      bookingStops: stops,
    });

    const serviceBlockEnd = result.isAvailable || result.reason !== "service_block"
      ? null
      : blocks.reduce<number | null>((latestEnd, block) => {
        const effectiveEnd = block.endedEarlyAt == null ? block.endAt : Math.min(block.endAt, block.endedEarlyAt);
        if ((block.status !== "active" && block.status !== "scheduled") || block.startAt > now || effectiveEnd <= now) return latestEnd;
        return latestEnd == null ? effectiveEnd : Math.max(latestEnd, effectiveEnd);
      }, null);
    const availableAfterDays = serviceBlockEnd == null ? null : Math.max(1, Math.ceil((serviceBlockEnd - now) / 86_400_000));

    return NextResponse.json({ carId, ...result, ...(availableAfterDays == null ? {} : { availableAfterDays }) }, { headers: noStoreHeaders });
  } catch {
    return NextResponse.json(
      { error: "Unable to check availability right now." },
      { status: 500, headers: noStoreHeaders },
    );
  }
}
