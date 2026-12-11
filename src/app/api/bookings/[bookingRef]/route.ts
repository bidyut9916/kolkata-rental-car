import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { bookings, cars, locations } from "@/lib/db/schema";
import { BOOKING_UPLOAD_SESSION_COOKIE, verifyBookingUploadSession } from "@/lib/uploads/r2-private";

const bookingRefSchema = z.string().regex(/^KCR-\d{4}-[A-F0-9]{8}$/);
const priceSnapshotSchema = z.object({
  currency: z.literal("INR"),
  amountUnit: z.literal("whole_rupees"),
  durationHours: z.number().int().nonnegative(),
  fullDays: z.number().int().nonnegative(),
  extraHours: z.number().int().nonnegative(),
  baseAmount: z.number().int().nonnegative(),
  extraHourAmount: z.number().int().nonnegative(),
  pickupFee: z.number().int().nonnegative(),
  dropFee: z.number().int().nonnegative(),
  addons: z.array(z.object({ id: z.string(), name: z.string(), price: z.number().int().nonnegative() }).strict()),
  addonsAmount: z.number().int().nonnegative(),
  discountAmount: z.number().int().nonnegative(),
  totalAmount: z.number().int().nonnegative(),
}).passthrough();

const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };

export async function GET(_request: Request, { params }: { params: Promise<{ bookingRef: string }> }) {
  const { bookingRef } = await params;
  if (!bookingRefSchema.safeParse(bookingRef).success) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404, headers: noStoreHeaders });
  }

  try {
    const cookieStore = await cookies();
    const session = verifyBookingUploadSession(cookieStore.get(BOOKING_UPLOAD_SESSION_COOKIE)?.value);
    if (!session) return NextResponse.json({ error: "Booking not found." }, { status: 404, headers: noStoreHeaders });

    const [booking] = await db.select({
      bookingRef: bookings.bookingRef,
      startAt: bookings.startAt,
      endAt: bookings.endAt,
      priceSnapshot: bookings.priceSnapshotJson,
      paymentMethod: bookings.paymentMethod,
      paymentStatus: bookings.paymentStatus,
      status: bookings.status,
      carName: cars.name,
      pickupLocationName: locations.name,
      pickupAddress: locations.address,
    }).from(bookings)
      .innerJoin(cars, eq(bookings.carId, cars.id))
      .innerJoin(locations, eq(bookings.pickupLocationId, locations.id))
      .where(and(
        eq(bookings.bookingRef, bookingRef),
        eq(bookings.bookingSessionId, session.sessionId),
      )).limit(1);

    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404, headers: noStoreHeaders });
    const price = priceSnapshotSchema.safeParse(booking.priceSnapshot);
    if (!price.success) return NextResponse.json({ error: "Booking summary is temporarily unavailable." }, { status: 503, headers: noStoreHeaders });

    return NextResponse.json({
      bookingRef: booking.bookingRef,
      startAt: booking.startAt,
      endAt: booking.endAt,
      carName: booking.carName,
      pickupLocation: { name: booking.pickupLocationName, address: booking.pickupAddress },
      price: price.data,
      paymentMethod: booking.paymentMethod,
      paymentStatus: booking.paymentStatus,
      status: booking.status,
    }, { headers: noStoreHeaders });
  } catch {
    return NextResponse.json({ error: "Unable to load the booking summary right now." }, { status: 503, headers: noStoreHeaders });
  }
}
