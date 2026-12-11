import { randomUUID } from "node:crypto";
import { getIP } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db, runD1AtomicBatch, type D1BatchStatement } from "@/lib/db/client";
import { sendBookingStatusUpdate } from "@/lib/email/send-booking-status-update";
import { bookingAddons, bookings, cars, locations, pricingSettings } from "@/lib/db/app-schema";
import { calculatePrice } from "@/lib/pricing";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("confirm_payment"), amountReceived: z.number().int().safe().positive().optional() }).strict(),
  z.object({ action: z.literal("reschedule"), startAt: z.number().int().safe().nonnegative(), endAt: z.number().int().safe().nonnegative() }).strict().refine((input) => input.endAt > input.startAt),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().min(3).max(500) }).strict(),
]);

const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };
const activeStatuses = ["pending", "awaiting_verification", "awaiting_payment", "confirmed"] as const;
const blockingStatuses = "'pending', 'awaiting_verification', 'awaiting_payment', 'confirmed', 'vehicle_handed_over', 'ongoing'";
const heldStatuses = "'pending', 'awaiting_verification', 'awaiting_payment'";
const ipConfig = { advanced: { ipAddress: { ipAddressHeaders: ["x-forwarded-for"] } } };

function json(response: unknown, status = 200) {
  return NextResponse.json(response, { status, headers: noStoreHeaders });
}

function availabilitySql() {
  return `NOT EXISTS (
    SELECT 1 FROM bookings b WHERE b.id <> bookings.id AND b.car_id = bookings.car_id
      AND b.status IN (${blockingStatuses})
      AND (b.status NOT IN (${heldStatuses}) OR b.hold_expires_at IS NULL OR b.hold_expires_at > ?)
      AND b.start_at < ? AND b.end_at > ?
  )
  AND NOT EXISTS (
    SELECT 1 FROM service_blocks sb WHERE sb.car_id = bookings.car_id AND sb.status IN ('scheduled', 'active')
      AND MIN(sb.end_at, COALESCE(sb.ended_early_at, sb.end_at)) > ? AND sb.start_at < ?
  )
  AND NOT EXISTS (
    SELECT 1 FROM booking_stops bs WHERE bs.is_active = 1
      AND ((bs.start_at < ? AND bs.end_at > ?) OR (bs.start_at <= ? AND bs.end_at > ?))
  )`;
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminApiSession(request);
  if (session instanceof Response) return session;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return json({ error: "Booking not found." }, 404);

  let origin: string;
  try { origin = new URL(request.url).origin; } catch { return json({ error: "Invalid request origin." }, 403); }
  if (request.headers.get("origin") !== origin) return json({ error: "Cross-origin booking actions are not allowed." }, 403);

  let raw: unknown;
  try { raw = await request.json(); } catch { return json({ error: "Request body must be valid JSON." }, 400); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return json({ error: "Check the action details and try again." }, 400);
  const input = parsed.data;

  try {
    const [booking] = await db.select({
      id: bookings.id,
      bookingRef: bookings.bookingRef,
      status: bookings.status,
      carId: bookings.carId,
      startAt: bookings.startAt,
      endAt: bookings.endAt,
      totalAmount: bookings.totalAmount,
      amountReceived: bookings.amountReceived,
      paymentStatus: bookings.paymentStatus,
      paymentMethod: bookings.paymentMethod,
      holdExpiresAt: bookings.holdExpiresAt,
      priceSnapshot: bookings.priceSnapshotJson,
      dailyRate: cars.dailyRate,
      pickupCharge: locations.charge,
      pickupIsFree: locations.isFree,
      pickupIsActive: locations.isActive,
    }).from(bookings)
      .innerJoin(cars, eq(bookings.carId, cars.id))
      .innerJoin(locations, eq(bookings.pickupLocationId, locations.id))
      .where(and(eq(bookings.id, id), eq(locations.id, bookings.pickupLocationId))).limit(1);
    if (!booking) return json({ error: "Booking not found." }, 404);

    const now = Date.now();
    const ip = getIP(new Request("http://localhost", { headers: request.headers }), ipConfig) ?? null;
    const activityId = randomUUID();
    let statements: D1BatchStatement[];
    let successStatus: string = booking.status;
    let auditDetails: Record<string, string | number | boolean | null> = { bookingRef: booking.bookingRef };

    if (input.action === "confirm_payment") {
      if (["cancelled", "rejected", "refunded"].includes(booking.status)) return json({ error: "Payment cannot be confirmed for this booking." }, 409);
      if (["pending", "awaiting_verification", "awaiting_payment"].includes(booking.status) && booking.holdExpiresAt != null && booking.holdExpiresAt <= now) {
        return json({ error: "This booking hold has expired. It cannot be confirmed as paid." }, 409);
      }
      const amount = input.amountReceived ?? Math.max(0, booking.totalAmount - booking.amountReceived);
      if (!Number.isSafeInteger(amount) || amount < 1 || booking.amountReceived + amount > booking.totalAmount) {
        return json({ error: "Payment amount must be positive and cannot exceed the outstanding balance." }, 422);
      }
      const newAmountReceived = booking.amountReceived + amount;
      const paymentStatus = newAmountReceived >= booking.totalAmount ? "paid" : "partial";
      statements = [
        {
          sql: `UPDATE bookings SET amount_received = ?, payment_status = ?, status = CASE WHEN status IN ('pending', 'awaiting_verification', 'awaiting_payment') THEN 'confirmed' ELSE status END, hold_expires_at = NULL, updated_at = ?
            WHERE id = ? AND amount_received = ? AND status NOT IN ('cancelled', 'rejected')
              AND (status NOT IN ('pending', 'awaiting_verification', 'awaiting_payment') OR hold_expires_at IS NULL OR hold_expires_at > ?)
            RETURNING id`,
          params: [newAmountReceived, paymentStatus, now, id, booking.amountReceived, now], returnsRows: true,
        },
        {
          sql: `INSERT INTO payments (id, booking_id, provider, amount, status, created_at)
            SELECT ?, ?, 'manual', ?, ?, ? WHERE changes() = 1`,
          params: [randomUUID(), id, amount, paymentStatus, now],
        },
        {
          sql: `INSERT INTO booking_activity (id, booking_id, event_type, actor_type, actor_id, ip, gps_lat, gps_lng, gps_accuracy_m, device_json, details_json, created_at)
            SELECT ?, ?, 'payment_confirmed', 'admin', ?, ?, NULL, NULL, NULL, NULL, ?, ? WHERE changes() = 1`,
          params: [activityId, id, session.user.id, ip, JSON.stringify({ amount, amountReceived: newAmountReceived, paymentStatus }), now],
        },
      ];
      successStatus = paymentStatus;
      auditDetails = { bookingRef: booking.bookingRef, amount, paymentStatus };
    } else if (input.action === "cancel") {
      if (["cancelled", "rejected", "completed", "returned"].includes(booking.status)) return json({ error: "This booking can no longer be cancelled." }, 409);
      statements = [
        {
          sql: "UPDATE bookings SET status = 'cancelled', cancel_reason = ?, hold_expires_at = NULL, updated_at = ? WHERE id = ? AND status = ? RETURNING id",
          params: [input.reason, now, id, booking.status], returnsRows: true,
        },
        {
          sql: `INSERT INTO booking_activity (id, booking_id, event_type, actor_type, actor_id, ip, gps_lat, gps_lng, gps_accuracy_m, device_json, details_json, created_at)
            SELECT ?, ?, 'booking_cancelled', 'admin', ?, ?, NULL, NULL, NULL, NULL, ?, ? WHERE changes() = 1`,
          params: [activityId, id, session.user.id, ip, JSON.stringify({ reason: input.reason }), now],
        },
      ];
      successStatus = "cancelled";
      auditDetails = { bookingRef: booking.bookingRef, previousStatus: booking.status };
    } else {
      if (!activeStatuses.includes(booking.status as (typeof activeStatuses)[number])) return json({ error: "Only active or awaiting bookings can be rescheduled." }, 409);
      if (input.startAt <= now) return json({ error: "Pick-up time must be in the future." }, 422);
      const snapshot = booking.priceSnapshot as { extraHourRate?: unknown; extraHourCapRule?: unknown; discountAmount?: unknown; addons?: unknown };
      const [settings] = await db.select({ extraHourRate: pricingSettings.extraHourRate, extraHourCapRule: pricingSettings.extraHourCapRule, minRentalHours: pricingSettings.minRentalHours, bufferHours: pricingSettings.bufferHours }).from(pricingSettings).limit(1);
      const dropId = (await db.select({ dropLocationId: bookings.dropLocationId }).from(bookings).where(eq(bookings.id, id)).limit(1))[0]?.dropLocationId;
      const [drop] = dropId ? await db.select({ charge: locations.charge, isFree: locations.isFree }).from(locations).where(and(eq(locations.id, dropId), eq(locations.isActive, true))).limit(1) : [];
      const selectedAddons = await db.select({ id: bookingAddons.addonId, name: bookingAddons.nameSnapshot, price: bookingAddons.priceSnapshot })
        .from(bookingAddons)
        .where(eq(bookingAddons.bookingId, id));
      if (!drop || !booking.pickupIsActive) return json({ error: "A booking location is no longer available." }, 409);
      const price = calculatePrice({
        startAt: input.startAt,
        endAt: input.endAt,
        dailyRate: booking.dailyRate,
        extraHourRate: settings?.extraHourRate ?? (typeof snapshot.extraHourRate === "number" ? snapshot.extraHourRate : 0),
        extraHourCapRule: settings?.extraHourCapRule === "uncapped" || snapshot.extraHourCapRule === "uncapped" ? "uncapped" : "daily_rate",
        minRentalHours: settings?.minRentalHours ?? 1,
        pickupLocation: { charge: booking.pickupCharge, isFree: booking.pickupIsFree },
        dropLocation: drop,
        selectedAddons,
        discountAmount: typeof snapshot.discountAmount === "number" ? snapshot.discountAmount : 0,
      });
      if (price.totalAmount < booking.amountReceived) {
        return json({ error: "The new total is below the amount already received. Resolve the payment difference before rescheduling." }, 409);
      }
      const buffer = (settings?.bufferHours ?? 0) * 60 * 60 * 1000;
      if (!Number.isSafeInteger(buffer) || !Number.isSafeInteger(input.startAt - buffer) || !Number.isSafeInteger(input.endAt + buffer)) return json({ error: "The selected period is invalid." }, 422);
      const nextPaymentStatus = booking.amountReceived === 0 ? "unpaid" : booking.amountReceived >= price.totalAmount ? "paid" : "partial";
      const nextStatus = booking.paymentMethod === "online" && nextPaymentStatus !== "paid" ? "awaiting_payment" : booking.status;
      const overlapSql = availabilitySql();
      statements = [
        {
          sql: `UPDATE bookings SET start_at = ?, end_at = ?, full_days = ?, extra_hours = ?, price_snapshot_json = ?, base_amount = ?, extra_hour_amount = ?, pickup_fee = ?, drop_fee = ?, addons_amount = ?, discount_amount = ?, total_amount = ?, payment_status = ?, status = ?, hold_expires_at = CASE WHEN ? = 'awaiting_payment' THEN ? ELSE NULL END, updated_at = ?
            WHERE id = ? AND status = ?
              AND EXISTS (SELECT 1 FROM cars c WHERE c.id = bookings.car_id AND c.is_active = 1 AND c.is_archived = 0)
              AND ${overlapSql}
          RETURNING id`,
          params: [input.startAt, input.endAt, price.fullDays, price.extraHours, JSON.stringify(price), price.baseAmount, price.extraHourAmount, price.pickupFee, price.dropFee, price.addonsAmount, price.discountAmount, price.totalAmount, nextPaymentStatus, nextStatus, nextStatus, nextStatus === "awaiting_payment" ? now + 30 * 60 * 1000 : null, now, id, booking.status,
            now, input.endAt + buffer, input.startAt - buffer, input.startAt, input.endAt, input.endAt, input.startAt, now, now],
          returnsRows: true,
        },
        {
          sql: `INSERT INTO booking_activity (id, booking_id, event_type, actor_type, actor_id, ip, gps_lat, gps_lng, gps_accuracy_m, device_json, details_json, created_at)
            SELECT ?, ?, 'booking_rescheduled', 'admin', ?, ?, NULL, NULL, NULL, NULL, ?, ? WHERE changes() = 1`,
          params: [activityId, id, session.user.id, ip, JSON.stringify({ oldStartAt: booking.startAt, oldEndAt: booking.endAt, newStartAt: input.startAt, newEndAt: input.endAt, oldTotal: booking.totalAmount, newTotal: price.totalAmount }), now],
        },
      ];
      successStatus = nextStatus;
      auditDetails = { bookingRef: booking.bookingRef, oldStartAt: booking.startAt, oldEndAt: booking.endAt, newStartAt: input.startAt, newEndAt: input.endAt, totalAmount: price.totalAmount };
    }

    const result = await runD1AtomicBatch(statements);
    if (result[0]?.rows.length !== 1) return json({ error: input.action === "reschedule" ? "The booking could not be rescheduled because availability changed." : "The booking changed before this action could be completed." }, 409);
    try {
      await recordAdminAuditEvent(request.headers, { action: `booking.${input.action}`, targetType: "booking", targetId: id, details: auditDetails });
    } catch {
      console.error("Admin booking audit event failed", { bookingRef: booking.bookingRef, action: input.action });
    }
    const statusEmail = input.action === "reschedule"
      ? {
        status: "rescheduled",
        message: `Your booking dates have been updated to ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(input.startAt)} through ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(input.endAt)}.`,
      }
      : input.action === "cancel"
        ? { status: "cancelled", message: `Your booking was cancelled. Reason: ${input.reason}` }
        : { status: "payment confirmed", message: "Your payment has been marked as received." };
    await sendBookingStatusUpdate({ bookingId: id, ...statusEmail });
    return json({ bookingId: id, status: successStatus });
  } catch (error) {
    if (error instanceof RangeError) return json({ error: error.message }, 422);
    return json({ error: "Unable to update the booking right now." }, 503);
  }
}
