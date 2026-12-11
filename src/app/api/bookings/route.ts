import { createHmac, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit-storage";
import { calculatePrice } from "@/lib/pricing";
import { sendBookingConfirmationEmails } from "@/lib/booking/booking-confirmation-email";
import { bookingOverlapGuard } from "@/lib/booking/booking-overlap-guard";
import { db, runD1AtomicBatch, type D1BatchStatement } from "@/lib/db/client";
import {
  addons,
  bookings,
  cars,
  emailOtps,
  locations,
  pricingSettings,
  termsVersions,
} from "@/lib/db/schema";
import { env } from "@/lib/env";
import {
  BOOKING_UPLOAD_SESSION_COOKIE,
  CUSTOMER_DOCUMENT_TYPES,
  verifyBookingUploadSession,
  verifyCustomerDocumentUpload,
  type CustomerDocumentType,
} from "@/lib/uploads/r2-private";

const phoneSchema = z.string().trim().regex(/^\+?[\d\s().-]+$/).transform((value) => {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}).pipe(z.string().regex(/^[6-9]\d{9}$/));

const gpsCaptureSchema = z.discriminatedUnion("permission", [
  z.object({
    permission: z.literal("granted"),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100_000),
  }).strict(),
  z.object({ permission: z.literal("denied") }).strict(),
  z.object({ permission: z.literal("unavailable") }).strict(),
]);

const requestSchema = z.object({
  idempotencyKey: z.string().uuid(),
  customer: z.object({
    name: z.string().trim().min(2).max(100),
    phone: phoneSchema,
    whatsapp: phoneSchema,
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  }).strict(),
  carId: z.string().uuid(),
  startAt: z.number().int().safe().nonnegative(),
  endAt: z.number().int().safe().nonnegative(),
  expectedTotal: z.number().int().safe().nonnegative(),
  pickupLocationId: z.string().uuid(),
  dropLocationId: z.string().uuid(),
  addonIds: z.array(z.string().uuid()).max(20).refine((ids) => new Set(ids).size === ids.length),
  paymentMethod: z.enum(["online", "pay_at_pickup"]),
  acceptedTermsVersionId: z.string().uuid(),
  timezone: z.string().trim().max(64).nullable(),
  gps: gpsCaptureSchema.nullable(),
  documents: z.array(z.object({
    documentType: z.enum(CUSTOMER_DOCUMENT_TYPES),
    objectKey: z.string().min(1).max(256),
  }).strict()).length(CUSTOMER_DOCUMENT_TYPES.length).refine((documents) => {
    const types = documents.map((document) => document.documentType);
    return new Set(types).size === CUSTOMER_DOCUMENT_TYPES.length &&
      CUSTOMER_DOCUMENT_TYPES.every((type) => types.includes(type));
  }),
}).strict().refine((input) => input.endAt > input.startAt, {
  message: "Return time must be after pick-up time.",
  path: ["endAt"],
});

const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };

function getClientIp(request: Request) {
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwardedIp && isIP(forwardedIp)) return forwardedIp;
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp && isIP(realIp) ? realIp : "unknown";
}

function validateTimeZone(timezone: string | null) {
  if (!timezone) return null;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: timezone }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

function parseUserAgent(userAgent: string | null) {
  if (!userAgent) return { browser: null, os: null, deviceType: null };
  const browser = /Edg(?:e|A|iOS)?\//i.test(userAgent) ? "Edge"
    : /OPR\//i.test(userAgent) ? "Opera"
      : /Firefox\//i.test(userAgent) ? "Firefox"
        : /CriOS\//i.test(userAgent) ? "Chrome"
          : /Chrome\//i.test(userAgent) ? "Chrome"
            : /Version\/.+Safari\//i.test(userAgent) ? "Safari"
              : null;
  const os = /Android/i.test(userAgent) ? "Android"
    : /iPhone|iPad|iPod/i.test(userAgent) ? "iOS"
      : /Windows NT/i.test(userAgent) ? "Windows"
        : /Mac OS X/i.test(userAgent) ? "macOS"
          : /Linux/i.test(userAgent) ? "Linux"
            : null;
  const deviceType = /iPad|Tablet/i.test(userAgent) ? "tablet"
    : /Mobile|iPhone|iPod|Android/i.test(userAgent) ? "mobile"
      : "desktop";
  return { browser, os, deviceType };
}

function availabilityFilter(input: {
  carId: string;
  dailyRate: number;
  pickupLocationId: string;
  pickupLocation: { charge: number; isFree: boolean };
  dropLocationId: string;
  dropLocation: { charge: number; isFree: boolean };
  termsVersionId: string;
  pricingSettings: { extraHourRate: number; extraHourCapRule: string; minRentalHours: number; bufferHours: number } | null;
  startAt: number;
  endAt: number;
  now: number;
  bufferMs: number;
  selectedAddons: { id: string; name: string; price: number }[];
}) {
  const bookingGuard = bookingOverlapGuard(input);
  return {
    sql: `
      EXISTS (SELECT 1 FROM cars c WHERE c.id = ? AND c.is_active = 1 AND c.is_archived = 0 AND c.daily_rate = ?)
      AND EXISTS (SELECT 1 FROM locations pl WHERE pl.id = ? AND pl.is_active = 1 AND pl.charge = ? AND pl.is_free = ?)
      AND EXISTS (SELECT 1 FROM locations dl WHERE dl.id = ? AND dl.is_active = 1 AND dl.charge = ? AND dl.is_free = ?)
      AND EXISTS (SELECT 1 FROM terms_versions tv WHERE tv.id = ? AND tv.is_current = 1)
      ${input.pricingSettings
        ? "AND EXISTS (SELECT 1 FROM pricing_settings ps WHERE ps.extra_hour_rate = ? AND ps.extra_hour_cap_rule = ? AND ps.min_rental_hours = ? AND ps.buffer_hours = ?)"
        : "AND NOT EXISTS (SELECT 1 FROM pricing_settings)"}
      AND ${bookingGuard.sql}
      AND NOT EXISTS (
        SELECT 1 FROM service_blocks sb
        WHERE sb.car_id = ? AND sb.status IN ('scheduled', 'active')
          AND MIN(sb.end_at, COALESCE(sb.ended_early_at, sb.end_at)) > ?
          AND sb.start_at < ?
      )
      AND NOT EXISTS (
        SELECT 1 FROM booking_stops bs
        WHERE bs.is_active = 1
          AND ((bs.start_at < ? AND bs.end_at > ?) OR (bs.start_at <= ? AND bs.end_at > ?))
      )
      ${input.selectedAddons.map(() => "AND EXISTS (SELECT 1 FROM addons a WHERE a.id = ? AND a.is_enabled = 1 AND a.name = ? AND a.price = ?)").join("\n      ")}
    `,
    params: [
      input.carId,
      input.dailyRate,
      input.pickupLocationId,
      input.pickupLocation.charge,
      Number(input.pickupLocation.isFree),
      input.dropLocationId,
      input.dropLocation.charge,
      Number(input.dropLocation.isFree),
      input.termsVersionId,
      ...(input.pricingSettings ? [
        input.pricingSettings.extraHourRate,
        input.pricingSettings.extraHourCapRule,
        input.pricingSettings.minRentalHours,
        input.pricingSettings.bufferHours,
      ] : []),
      ...bookingGuard.params,
      input.carId,
      input.startAt,
      input.endAt,
      input.endAt,
      input.startAt,
      input.now,
      input.now,
      ...input.selectedAddons.flatMap((addon) => [addon.id, addon.name, addon.price]),
    ],
  };
}

function bookingIdempotencyHash(sessionId: string, key: string, requestFingerprint: string) {
  if (!env.BOOKING_SESSION_SECRET) throw new Error("Booking sessions are not configured.");
  return createHmac("sha256", env.BOOKING_SESSION_SECRET)
    .update(`booking:v1:${sessionId}:${key}:${requestFingerprint}`)
    .digest("hex");
}

function bookingReference(now: number) {
  const year = new Intl.DateTimeFormat("en", { timeZone: "Asia/Kolkata", year: "numeric" }).format(now);
  return `KCR-${year}-${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
}

export async function POST(request: Request) {
  let origin: string;
  try {
    origin = new URL(request.url).origin;
  } catch {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403, headers: noStoreHeaders });
  }
  if (request.headers.get("origin") !== origin) {
    return NextResponse.json({ error: "Cross-origin booking requests are not allowed." }, { status: 403, headers: noStoreHeaders });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 32_000) {
    return NextResponse.json({ error: "Booking request is too large." }, { status: 413, headers: noStoreHeaders });
  }
  let body: unknown;
  try {
    const bodyText = await request.text();
    if (bodyText.length > 32_000) return NextResponse.json({ error: "Booking request is too large." }, { status: 413, headers: noStoreHeaders });
    body = JSON.parse(bodyText);
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400, headers: noStoreHeaders });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Review your booking details, payment choice, documents, and terms acceptance." }, { status: 400, headers: noStoreHeaders });
  }

  const input = parsed.data;
  const now = Date.now();
  if (input.startAt <= now) {
    return NextResponse.json({ error: "Pick-up time must be in the future." }, { status: 400, headers: noStoreHeaders });
  }

  try {
    const cookieStore = await cookies();
    const session = verifyBookingUploadSession(cookieStore.get(BOOKING_UPLOAD_SESSION_COOKIE)?.value);
    if (!session) return NextResponse.json({ error: "Your booking session has expired. Restart the booking process." }, { status: 401, headers: noStoreHeaders });

    const canonicalDocuments = [...input.documents].sort((a, b) => a.documentType.localeCompare(b.documentType));
    const fingerprint = JSON.stringify({
      customer: input.customer,
      carId: input.carId,
      startAt: input.startAt,
      endAt: input.endAt,
      expectedTotal: input.expectedTotal,
      pickupLocationId: input.pickupLocationId,
      dropLocationId: input.dropLocationId,
      addonIds: [...input.addonIds].sort(),
      paymentMethod: input.paymentMethod,
      acceptedTermsVersionId: input.acceptedTermsVersionId,
      documents: canonicalDocuments,
    });
    const idempotencyKey = bookingIdempotencyHash(session.sessionId, input.idempotencyKey, fingerprint);
    const [existingBooking] = await db.select({ bookingRef: bookings.bookingRef, status: bookings.status, holdExpiresAt: bookings.holdExpiresAt })
      .from(bookings).where(and(
        eq(bookings.idempotencyKey, idempotencyKey),
        eq(bookings.bookingSessionId, session.sessionId),
      )).limit(1);
    if (existingBooking) {
      try {
        await sendBookingConfirmationEmails(existingBooking.bookingRef);
      } catch {
        console.error("Booking confirmation email retry failed", { bookingRef: existingBooking.bookingRef });
      }
      return NextResponse.json({
        bookingRef: existingBooking.bookingRef,
        status: existingBooking.status,
        holdExpiresAt: existingBooking.holdExpiresAt,
      }, { headers: noStoreHeaders });
    }

    const ip = getClientIp(request);
    const userAgentHeader = request.headers.get("user-agent");
    const userAgent = userAgentHeader ? userAgentHeader.slice(0, 512) : null;
    const userAgentDetails = parseUserAgent(userAgent);
    const timezone = validateTimeZone(input.timezone);
    const [sessionLimit, emailLimit, ipLimit] = await Promise.all([
      consumeAuthRateLimit(`booking:create:session:${session.sessionId}`, { window: 60 * 60, max: 10 }),
      consumeAuthRateLimit(`booking:create:email:${input.customer.email}`, { window: 60 * 60, max: 5 }),
      consumeAuthRateLimit(`booking:create:ip:${ip}`, { window: 60 * 60, max: 10 }),
    ]);
    if (!sessionLimit.allowed || !emailLimit.allowed || !ipLimit.allowed) {
      const retryAfter = Math.max(sessionLimit.retryAfter ?? 0, emailLimit.retryAfter ?? 0, ipLimit.retryAfter ?? 0, 1);
      return NextResponse.json(
        { error: "Too many booking attempts. Please wait before trying again.", retryAfter },
        { status: 429, headers: { ...noStoreHeaders, "Retry-After": String(retryAfter) } },
      );
    }

    const [verifiedOtp] = await db.select({ verifiedAt: emailOtps.verifiedAt })
      .from(emailOtps).where(and(
        eq(emailOtps.bookingSessionId, session.sessionId),
        eq(emailOtps.email, input.customer.email),
        isNotNull(emailOtps.verifiedAt),
      )).orderBy(desc(emailOtps.verifiedAt)).limit(1);
    if (!verifiedOtp?.verifiedAt) {
      return NextResponse.json({ error: "Verify your email before submitting the booking." }, { status: 403, headers: noStoreHeaders });
    }

    const documentTypes = new Set<CustomerDocumentType>();
    const verifiedDocuments = await Promise.all(input.documents.map(async (document) => {
      documentTypes.add(document.documentType);
      return verifyCustomerDocumentUpload({
        sessionId: session.sessionId,
        documentType: document.documentType,
        objectKey: document.objectKey,
      });
    }));
    if (documentTypes.size !== CUSTOMER_DOCUMENT_TYPES.length) {
      return NextResponse.json({ error: "Upload all required identity documents before submitting." }, { status: 400, headers: noStoreHeaders });
    }

    const [car, pickupLocation, dropLocation, settings, currentTerms] = await Promise.all([
      db.select({ id: cars.id, dailyRate: cars.dailyRate }).from(cars).where(and(
        eq(cars.id, input.carId), eq(cars.isActive, true), eq(cars.isArchived, false),
      )).limit(1).then((rows) => rows[0]),
      db.select({ id: locations.id, charge: locations.charge, isFree: locations.isFree }).from(locations).where(and(
        eq(locations.id, input.pickupLocationId), eq(locations.isActive, true),
      )).limit(1).then((rows) => rows[0]),
      db.select({ id: locations.id, charge: locations.charge, isFree: locations.isFree }).from(locations).where(and(
        eq(locations.id, input.dropLocationId), eq(locations.isActive, true),
      )).limit(1).then((rows) => rows[0]),
      db.select({
        extraHourRate: pricingSettings.extraHourRate,
        extraHourCapRule: pricingSettings.extraHourCapRule,
        minRentalHours: pricingSettings.minRentalHours,
        bufferHours: pricingSettings.bufferHours,
      }).from(pricingSettings).limit(1).then((rows) => rows[0]),
      db.select({ id: termsVersions.id }).from(termsVersions).where(and(
        eq(termsVersions.id, input.acceptedTermsVersionId), eq(termsVersions.isCurrent, true),
      )).limit(1).then((rows) => rows[0]),
    ]);

    if (!car) return NextResponse.json({ error: "The selected car is no longer available." }, { status: 409, headers: noStoreHeaders });
    if (!pickupLocation || !dropLocation) {
      return NextResponse.json({ error: "A selected pick-up or return location is no longer available." }, { status: 409, headers: noStoreHeaders });
    }
    if (!currentTerms) {
      return NextResponse.json({ error: "The booking terms have changed. Review and accept the current terms again." }, { status: 409, headers: noStoreHeaders });
    }

    const selectedAddons = input.addonIds.length === 0
      ? []
      : await db.select({ id: addons.id, name: addons.name, price: addons.price }).from(addons).where(and(
        eq(addons.isEnabled, true),
        inArray(addons.id, input.addonIds),
      ));
    if (selectedAddons.length !== input.addonIds.length) {
      return NextResponse.json({ error: "A selected add-on is no longer available. Review your choices." }, { status: 409, headers: noStoreHeaders });
    }

    const price = calculatePrice({
      startAt: input.startAt,
      endAt: input.endAt,
      dailyRate: car.dailyRate,
      extraHourRate: settings?.extraHourRate ?? 0,
      extraHourCapRule: settings?.extraHourCapRule === "uncapped" ? "uncapped" : "daily_rate",
      minRentalHours: settings?.minRentalHours ?? 24,
      pickupLocation,
      dropLocation,
      selectedAddons,
      discountAmount: 0,
    });
    if (input.expectedTotal !== price.totalAmount) {
      return NextResponse.json({
        error: "The price changed since your last review. Check the updated breakdown before submitting again.",
        price,
      }, { status: 409, headers: noStoreHeaders });
    }
    const bufferHours = settings?.bufferHours ?? 0;
    const bufferMs = bufferHours * 60 * 60 * 1000;
    if (!Number.isSafeInteger(bufferMs) || !Number.isSafeInteger(input.endAt + bufferMs)) {
      return NextResponse.json({ error: "The selected booking period is not supported." }, { status: 400, headers: noStoreHeaders });
    }

    const bookingId = randomUUID();
    const customerId = randomUUID();
    const reference = bookingReference(now);
    const holdExpiresAt = input.paymentMethod === "online" ? now + 30 * 60 * 1000 : null;
    const status = input.paymentMethod === "online" ? "awaiting_payment" : "pending";
    const filter = availabilityFilter({
      carId: input.carId,
      dailyRate: car.dailyRate,
      pickupLocationId: input.pickupLocationId,
      pickupLocation,
      dropLocationId: input.dropLocationId,
      dropLocation,
      termsVersionId: currentTerms.id,
      pricingSettings: settings ?? null,
      startAt: input.startAt,
      endAt: input.endAt,
      now,
      bufferMs,
      selectedAddons,
    });

    const statements: D1BatchStatement[] = [
      {
        sql: `INSERT INTO customers (id, name, phone, email, whatsapp, created_at)
          SELECT ?, ?, ?, ?, ?, ?
          WHERE ${filter.sql}
            AND NOT EXISTS (SELECT 1 FROM bookings WHERE booking_session_id = ?)
          ON CONFLICT(email, phone) DO UPDATE SET name = excluded.name, whatsapp = excluded.whatsapp`,
        params: [customerId, input.customer.name, input.customer.phone, input.customer.email, input.customer.whatsapp, now, ...filter.params, session.sessionId],
      },
      {
        sql: `INSERT INTO bookings (
            id, booking_ref, booking_session_id, idempotency_key, customer_id, car_id,
            pickup_location_id, drop_location_id, start_at, end_at, full_days, extra_hours,
            price_snapshot_json, base_amount, extra_hour_amount, pickup_fee, drop_fee,
            addons_amount, discount_amount, total_amount, payment_method, payment_status,
            amount_received, status, terms_version_id, terms_accepted_at, email_verified_at, hold_expires_at
          )
          SELECT ?, ?, ?, ?, c.id, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', 0, ?, ?, ?, ?, ?
          FROM customers c
          WHERE c.email = ? AND c.phone = ?
            AND ${filter.sql}
            AND NOT EXISTS (SELECT 1 FROM bookings WHERE booking_session_id = ?)
          ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
          RETURNING id`,
        params: [
          bookingId, reference, session.sessionId, idempotencyKey,
          input.carId, input.pickupLocationId, input.dropLocationId, input.startAt, input.endAt,
          price.fullDays, price.extraHours, JSON.stringify(price), price.baseAmount,
          price.extraHourAmount, price.pickupFee, price.dropFee, price.addonsAmount,
          price.discountAmount, price.totalAmount, input.paymentMethod, status,
          currentTerms.id, now, verifiedOtp.verifiedAt, holdExpiresAt,
          input.customer.email, input.customer.phone, ...filter.params, session.sessionId,
        ],
        returnsRows: true,
      },
      ...selectedAddons.map((addon): D1BatchStatement => ({
        sql: `INSERT INTO booking_addons (id, booking_id, addon_id, name_snapshot, price_snapshot)
          SELECT ?, ?, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM bookings WHERE id = ? AND idempotency_key = ?)`,
        params: [randomUUID(), bookingId, addon.id, addon.name, addon.price, bookingId, idempotencyKey],
      })),
      ...verifiedDocuments.map((document): D1BatchStatement => ({
        sql: `INSERT INTO booking_documents (id, booking_id, type, r2_key, mime, size_bytes)
          SELECT ?, ?, ?, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM bookings WHERE id = ? AND idempotency_key = ?)`,
        params: [randomUUID(), bookingId, document.documentType, document.objectKey, document.mime, document.sizeBytes, bookingId, idempotencyKey],
      })),
      {
        sql: `INSERT INTO booking_tech (
            id, booking_id, ip, gps_lat, gps_lng, gps_accuracy_m, gps_permission,
            timezone, browser, os, device_type, user_agent, session_ref
          )
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM bookings WHERE id = ? AND idempotency_key = ?)`,
        params: [
          randomUUID(),
          bookingId,
          ip === "unknown" ? null : ip,
          input.gps?.permission === "granted" ? input.gps.latitude : null,
          input.gps?.permission === "granted" ? input.gps.longitude : null,
          input.gps?.permission === "granted" ? input.gps.accuracy : null,
          input.gps?.permission ?? null,
          timezone,
          userAgentDetails.browser,
          userAgentDetails.os,
          userAgentDetails.deviceType,
          userAgent,
          session.sessionId,
          bookingId,
          idempotencyKey,
        ],
      },
      {
        sql: `INSERT INTO booking_activity (
            id, booking_id, event_type, actor_type, actor_id, ip, gps_lat, gps_lng,
            gps_accuracy_m, device_json, details_json, created_at
          )
          SELECT ?, ?, 'email_otp_verified', 'customer', NULL, NULL, NULL, NULL, NULL, NULL, ?, ?
          WHERE EXISTS (SELECT 1 FROM bookings WHERE id = ? AND idempotency_key = ?)`,
        params: [randomUUID(), bookingId, JSON.stringify({ emailVerified: true }), verifiedOtp.verifiedAt, bookingId, idempotencyKey],
      },
      ...(input.gps?.permission === "granted" ? [{
        sql: `INSERT INTO booking_activity (
            id, booking_id, event_type, actor_type, actor_id, ip, gps_lat, gps_lng,
            gps_accuracy_m, device_json, details_json, created_at
          )
          SELECT ?, ?, 'gps_captured', 'customer', NULL, ?, ?, ?, ?, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM bookings WHERE id = ? AND idempotency_key = ?)`,
        params: [
          randomUUID(), bookingId, ip === "unknown" ? null : ip,
          input.gps.latitude, input.gps.longitude, input.gps.accuracy,
          JSON.stringify({ browser: userAgentDetails.browser, os: userAgentDetails.os, deviceType: userAgentDetails.deviceType }),
          JSON.stringify({ permission: "granted", source: "customer_opt_in" }),
          now, bookingId, idempotencyKey,
        ],
      }] : []),
      {
        sql: `INSERT INTO booking_activity (
            id, booking_id, event_type, actor_type, actor_id, ip, gps_lat, gps_lng,
            gps_accuracy_m, device_json, details_json, created_at
          )
          SELECT ?, ?, 'booking_submitted', 'customer', NULL, ?, ?, ?, ?, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM bookings WHERE id = ? AND idempotency_key = ?)`,
        params: [
          randomUUID(),
          bookingId,
          ip === "unknown" ? null : ip,
          input.gps?.permission === "granted" ? input.gps.latitude : null,
          input.gps?.permission === "granted" ? input.gps.longitude : null,
          input.gps?.permission === "granted" ? input.gps.accuracy : null,
          JSON.stringify({
            browser: userAgentDetails.browser,
            os: userAgentDetails.os,
            deviceType: userAgentDetails.deviceType,
            timezone,
          }),
          JSON.stringify({
            paymentMethod: input.paymentMethod,
            termsVersionId: currentTerms.id,
            gpsPermission: input.gps?.permission ?? null,
            totalAmount: price.totalAmount,
            currency: price.currency,
          }),
          now,
          bookingId,
          idempotencyKey,
        ],
      },
      {
        sql: "SELECT id, booking_ref AS bookingRef, status, hold_expires_at AS holdExpiresAt FROM bookings WHERE idempotency_key = ? AND booking_session_id = ? LIMIT 1",
        params: [idempotencyKey, session.sessionId],
        returnsRows: true,
      },
    ];

    const batchResults = await runD1AtomicBatch(statements);
    const savedBooking = batchResults.at(-1)?.rows[0];
    if (!savedBooking || typeof savedBooking.bookingRef !== "string") {
      return NextResponse.json({ error: "The booking could not be created because the car, terms, or booking session changed. Review and submit again." }, { status: 409, headers: noStoreHeaders });
    }

    try {
      await sendBookingConfirmationEmails(savedBooking.bookingRef);
    } catch {
      console.error("Booking confirmation email delivery failed", { bookingRef: savedBooking.bookingRef });
    }

    return NextResponse.json({
      bookingRef: savedBooking.bookingRef,
      status: savedBooking.status,
      holdExpiresAt: savedBooking.holdExpiresAt ?? null,
    }, { headers: noStoreHeaders });
  } catch (error) {
    if (error instanceof RangeError) {
      return NextResponse.json({ error: error.message }, { status: 422, headers: noStoreHeaders });
    }
    return NextResponse.json({ error: "Unable to submit the booking right now. Please try again." }, { status: 503, headers: noStoreHeaders });
  }
}
