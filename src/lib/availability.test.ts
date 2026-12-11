import { describe, expect, it } from "vitest";
import { checkCarAvailability, intervalsOverlap, type AvailabilityInput } from "./availability";

const baseInput: AvailabilityInput = {
  requested: { startAt: 100_000, endAt: 200_000 },
  now: 0,
  car: { isActive: true, isArchived: false },
  bufferHours: 0,
  bookings: [],
  serviceBlocks: [],
  bookingStops: [],
};

describe("availability intervals", () => {
  it("treats intervals as half-open at exact boundaries", () => {
    expect(intervalsOverlap({ startAt: 0, endAt: 10 }, { startAt: 10, endAt: 20 })).toBe(false);
    expect(intervalsOverlap({ startAt: 0, endAt: 11 }, { startAt: 10, endAt: 20 })).toBe(true);
  });

  it("applies a buffer around an existing booking", () => {
    const result = checkCarAvailability({
      ...baseInput,
      bookings: [{ startAt: 200_000, endAt: 300_000, status: "confirmed" }],
      bufferHours: 1,
    });
    expect(result).toEqual({ isAvailable: false, reason: "existing_booking" });
  });

  it("ignores an expired pending hold but respects an unexpired hold", () => {
    const booking = { startAt: 150_000, endAt: 250_000, status: "pending" as const, holdExpiresAt: 100 };
    expect(checkCarAvailability({ ...baseInput, now: 101, bookings: [booking] })).toEqual({ isAvailable: true });
    expect(
      checkCarAvailability({ ...baseInput, now: 50, bookings: [{ ...booking, holdExpiresAt: 51 }] }),
    ).toEqual({ isAvailable: false, reason: "existing_booking" });
  });

  it("blocks scheduled service and booking stop windows, including stop creation time", () => {
    expect(
      checkCarAvailability({
        ...baseInput,
        serviceBlocks: [{ startAt: 150_000, endAt: 250_000, status: "scheduled" }],
      }),
    ).toEqual({ isAvailable: false, reason: "service_block" });
    expect(
      checkCarAvailability({
        ...baseInput,
        now: 150_000,
        bookingStops: [{ startAt: 140_000, endAt: 160_000, isActive: true }],
      }),
    ).toEqual({ isAvailable: false, reason: "booking_stop" });
  });

  it("blocks an active service block when rental dates overlap", () => {
    expect(checkCarAvailability({
      ...baseInput,
      serviceBlocks: [{ startAt: 90_000, endAt: 150_000, status: "active" }],
    })).toEqual({ isAvailable: false, reason: "service_block" });
  });

  it("treats service periods as half-open intervals at both boundaries", () => {
    expect(checkCarAvailability({
      ...baseInput,
      requested: { startAt: 200_000, endAt: 250_000 },
      serviceBlocks: [{ startAt: 150_000, endAt: 200_000, status: "active" }],
    })).toEqual({ isAvailable: true });
    expect(checkCarAvailability({
      ...baseInput,
      requested: { startAt: 50_000, endAt: 100_000 },
      serviceBlocks: [{ startAt: 100_000, endAt: 150_000, status: "scheduled" }],
    })).toEqual({ isAvailable: true });
  });

  it("uses an early end as the effective end of an active service period", () => {
    const serviceBlock = { startAt: 50_000, endAt: 250_000, endedEarlyAt: 90_000, status: "active" as const };
    expect(checkCarAvailability({
      ...baseInput,
      requested: { startAt: 90_000, endAt: 120_000 },
      serviceBlocks: [serviceBlock],
    })).toEqual({ isAvailable: true });
    expect(checkCarAvailability({
      ...baseInput,
      requested: { startAt: 80_000, endAt: 100_000 },
      serviceBlocks: [serviceBlock],
    })).toEqual({ isAvailable: false, reason: "service_block" });
  });

  it("does not block for an inactive service block or inactive car stop", () => {
    expect(
      checkCarAvailability({
        ...baseInput,
        serviceBlocks: [{ startAt: 150_000, endAt: 250_000, status: "ended" }],
        bookingStops: [{ startAt: 150_000, endAt: 250_000, isActive: false }],
      }),
    ).toEqual({ isAvailable: true });
  });
});
