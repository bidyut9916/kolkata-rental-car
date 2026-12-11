import { randomUUID } from "node:crypto";
import { getIP } from "better-auth/api";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { sendBookingStatusUpdate } from "@/lib/email/send-booking-status-update";
import { db, runD1AtomicBatch, type D1BatchStatement } from "@/lib/db/client";
import { bookings, pricingSettings } from "@/lib/db/app-schema";

const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), bookingId: z.string().uuid() }).strict(),
  z.object({ action: z.literal("reject"), bookingId: z.string().uuid(), reason: z.string().trim().min(3).max(500) }).strict(),
]);
const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };
const actionableStatuses = ["pending", "awaiting_verification", "awaiting_payment"] as const;
const blockingStatuses = "'pending', 'awaiting_verification', 'awaiting_payment', 'confirmed', 'vehicle_handed_over', 'ongoing'";
const heldStatuses = "'pending', 'awaiting_verification', 'awaiting_payment'";
const ipOptions = { advanced: { ipAddress: { ipAddressHeaders: ["x-forwarded-for"] } } };

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminApiSession(request);
  if (session instanceof Response) return session;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404, headers: noStoreHeaders });
  }

  let origin: string;
  try {
    origin = new URL(request.url).origin;
  } catch {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403, headers: noStoreHeaders });
  }
  if (request.headers.get("origin") !== origin) {
    return NextResponse.json({ error: "Cross-origin booking actions are not allowed." }, { status: 403, headers: noStoreHeaders });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400, headers: noStoreHeaders });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the booking action and rejection reason." }, { status: 400, headers: noStoreHeaders });

  const input = parsed.data;
  if (input.bookingId !== id) return NextResponse.json({ error: "Booking not found." }, { status: 404, headers: noStoreHeaders });
  const [booking] = await db.select({
    id: bookings.id,
    bookingRef: bookings.bookingRef,
    status: bookings.status,
    startAt: bookings.startAt,
    endAt: bookings.endAt,
  }).from(bookings).where(eq(bookings.id, input.bookingId)).limit(1);
  if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404, headers: noStoreHeaders });
  if (!actionableStatuses.includes(booking.status as (typeof actionableStatuses)[number])) {
    return NextResponse.json({ error: "This booking can no longer be approved or rejected." }, { status: 409, headers: noStoreHeaders });
  }

  const now = Date.now();
  const [settings] = await db.select({ bufferHours: pricingSettings.bufferHours }).from(pricingSettings).limit(1);
  const bufferMs = (settings?.bufferHours ?? 0) * 60 * 60 * 1000;
  if (!Number.isSafeInteger(bufferMs) || !Number.isSafeInteger(booking.startAt - bufferMs) || !Number.isSafeInteger(booking.endAt + bufferMs)) {
    return NextResponse.json({ error: "The booking period is invalid." }, { status: 422, headers: noStoreHeaders });
  }

  const requestHeaders = request.headers;
  const ip = getIP(new Request("http://localhost", { headers: requestHeaders }), ipOptions) ?? null;
  const activityId = randomUUID();
  const statements: D1BatchStatement[] = input.action === "approve" ? [
    {
      sql: `UPDATE bookings
        SET status = 'confirmed', updated_at = ?
        WHERE id = ?
          AND status IN (${actionableStatuses.map(() => "?").join(", ")})
          AND (status NOT IN (${heldStatuses}) OR hold_expires_at IS NULL OR hold_expires_at > ?)
          AND EXISTS (SELECT 1 FROM cars c WHERE c.id = bookings.car_id AND c.is_active = 1 AND c.is_archived = 0)
          AND NOT EXISTS (
            SELECT 1 FROM bookings b
            WHERE b.id <> bookings.id AND b.car_id = bookings.car_id
              AND b.status IN (${blockingStatuses})
              AND (b.status NOT IN (${heldStatuses}) OR b.hold_expires_at IS NULL OR b.hold_expires_at > ?)
              AND b.start_at < bookings.end_at + ? AND b.end_at > bookings.start_at - ?
          )
          AND NOT EXISTS (
            SELECT 1 FROM service_blocks sb
            WHERE sb.car_id = bookings.car_id AND sb.status IN ('scheduled', 'active')
              AND MIN(sb.end_at, COALESCE(sb.ended_early_at, sb.end_at)) > bookings.start_at - ?
              AND sb.start_at < bookings.end_at + ?
          )
          AND NOT EXISTS (
            SELECT 1 FROM booking_stops bs WHERE bs.is_active = 1
              AND ((bs.start_at < bookings.end_at + ? AND bs.end_at > bookings.start_at - ?)
                OR (bs.start_at <= ? AND bs.end_at > ?))
          )
        RETURNING id`,
      params: [
        now, booking.id, ...actionableStatuses, now, now,
        bufferMs, bufferMs, bufferMs, bufferMs, bufferMs, bufferMs, now, now,
      ],
      returnsRows: true,
    },
    {
      sql: `INSERT INTO booking_activity (
        id, booking_id, event_type, actor_type, actor_id, ip, gps_lat, gps_lng,
        gps_accuracy_m, device_json, details_json, created_at
      ) SELECT ?, ?, 'booking_approved', 'admin', ?, ?, NULL, NULL, NULL, NULL, ?, ?
        WHERE changes() = 1 AND EXISTS (SELECT 1 FROM bookings WHERE id = ? AND status = 'confirmed')`,
      params: [activityId, booking.id, session.user.id, ip, JSON.stringify({ previousStatus: booking.status }), now, booking.id],
    },
  ] : [
    {
      sql: `UPDATE bookings SET status = 'rejected', cancel_reason = ?, updated_at = ?
        WHERE id = ? AND status IN (${actionableStatuses.map(() => "?").join(", ")})
        RETURNING id`,
      params: [input.reason, now, booking.id, ...actionableStatuses],
      returnsRows: true,
    },
    {
      sql: `INSERT INTO booking_activity (
        id, booking_id, event_type, actor_type, actor_id, ip, gps_lat, gps_lng,
        gps_accuracy_m, device_json, details_json, created_at
      ) SELECT ?, ?, 'booking_rejected', 'admin', ?, ?, NULL, NULL, NULL, NULL, ?, ?
        WHERE changes() = 1 AND EXISTS (SELECT 1 FROM bookings WHERE id = ? AND status = 'rejected')`,
      params: [activityId, booking.id, session.user.id, ip, JSON.stringify({ reason: input.reason }), now, booking.id],
    },
  ];

  try {
    const results = await runD1AtomicBatch(statements);
    if (results[0]?.rows.length !== 1) {
      return NextResponse.json({ error: input.action === "approve"
        ? "The booking could not be approved because availability changed or its payment hold expired."
        : "The booking status changed before it could be rejected." }, { status: 409, headers: noStoreHeaders });
    }
    try {
      await recordAdminAuditEvent(requestHeaders, {
        action: input.action === "approve" ? "booking.approved" : "booking.rejected",
        targetType: "booking",
        targetId: booking.id,
        details: { bookingRef: booking.bookingRef, previousStatus: booking.status },
      });
    } catch {
      console.error("Admin booking audit event failed", { bookingRef: booking.bookingRef, action: input.action });
    }
    await sendBookingStatusUpdate({
      bookingId: booking.id,
      status: input.action === "approve" ? "confirmed" : "rejected",
      message: input.action === "approve"
        ? "Your booking request has been approved. Please contact us if you need help with your trip."
        : `Your booking request could not be accepted. Reason: ${input.reason}`,
    });
    return NextResponse.json({ bookingId: booking.id, status: input.action === "approve" ? "confirmed" : "rejected" }, { headers: noStoreHeaders });
  } catch {
    return NextResponse.json({ error: "Unable to update the booking right now." }, { status: 503, headers: noStoreHeaders });
  }
}
