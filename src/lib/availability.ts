import { z } from "zod";

const timestampSchema = z.number().int().nonnegative();
const intervalSchema = z
  .object({ startAt: timestampSchema, endAt: timestampSchema })
  .refine((interval) => interval.endAt > interval.startAt, {
    message: "End time must be after start time",
  });

const bookingStatusSchema = z.enum([
  "pending",
  "awaiting_verification",
  "awaiting_payment",
  "confirmed",
  "vehicle_handed_over",
  "ongoing",
  "returned",
  "completed",
  "cancelled",
  "rejected",
]);

const serviceStatusSchema = z.enum(["scheduled", "active", "ended", "cancelled"]);

export const availabilityInputSchema = z
  .object({
    requested: intervalSchema,
    now: timestampSchema,
    car: z.object({ isActive: z.boolean(), isArchived: z.boolean() }),
    bufferHours: z.number().int().nonnegative().default(0),
    bookings: z.array(
      intervalSchema.extend({
        status: bookingStatusSchema,
        holdExpiresAt: timestampSchema.nullable().optional(),
      }),
    ),
    serviceBlocks: z.array(
      intervalSchema.extend({
        status: serviceStatusSchema,
        endedEarlyAt: timestampSchema.nullable().optional(),
      }),
    ),
    bookingStops: z.array(intervalSchema.extend({ isActive: z.boolean() })),
  })
  .strict();

export type AvailabilityInput = z.input<typeof availabilityInputSchema>;
export type AvailabilityReason =
  | "car_unavailable"
  | "booking_stop"
  | "service_block"
  | "existing_booking";
export type AvailabilityResult =
  | { isAvailable: true }
  | { isAvailable: false; reason: AvailabilityReason };

const blockingBookingStatuses = new Set([
  "pending",
  "awaiting_verification",
  "awaiting_payment",
  "confirmed",
  "vehicle_handed_over",
  "ongoing",
]);

const holdStatuses = new Set(["pending", "awaiting_verification", "awaiting_payment"]);

/** Uses half-open intervals, allowing one rental to start when another ends. */
export function intervalsOverlap(
  first: { startAt: number; endAt: number },
  second: { startAt: number; endAt: number },
): boolean {
  return first.startAt < second.endAt && first.endAt > second.startAt;
}

/** Evaluates availability from server-loaded records; it does not query or mutate the database. */
export function checkCarAvailability(input: AvailabilityInput): AvailabilityResult {
  const data = availabilityInputSchema.parse(input);

  if (!data.car.isActive || data.car.isArchived) {
    return { isAvailable: false, reason: "car_unavailable" };
  }

  const requested = data.requested;
  const isStopped = data.bookingStops.some(
    (stop) =>
      stop.isActive &&
      (intervalsOverlap(requested, stop) ||
        (data.now >= stop.startAt && data.now < stop.endAt)),
  );
  if (isStopped) return { isAvailable: false, reason: "booking_stop" };

  const serviceBlocked = data.serviceBlocks.some((block) => {
    if (block.status !== "scheduled" && block.status !== "active") return false;
    const endAt = block.endedEarlyAt == null ? block.endAt : Math.min(block.endAt, block.endedEarlyAt);
    return endAt > block.startAt && intervalsOverlap(requested, { startAt: block.startAt, endAt });
  });
  if (serviceBlocked) return { isAvailable: false, reason: "service_block" };

  const bufferMs = data.bufferHours * 60 * 60 * 1000;
  const bookingBlocked = data.bookings.some((booking) => {
    if (!blockingBookingStatuses.has(booking.status)) return false;
    if (
      holdStatuses.has(booking.status) &&
      booking.holdExpiresAt != null &&
      booking.holdExpiresAt <= data.now
    ) {
      return false;
    }
    return intervalsOverlap(requested, {
      startAt: booking.startAt - bufferMs,
      endAt: booking.endAt + bufferMs,
    });
  });
  if (bookingBlocked) return { isAvailable: false, reason: "existing_booking" };

  return { isAvailable: true };
}
