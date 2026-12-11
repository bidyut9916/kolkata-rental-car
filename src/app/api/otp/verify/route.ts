import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { isIP } from "node:net";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit-storage";
import { db } from "@/lib/db/client";
import { emailOtps } from "@/lib/db/schema";
import { EMAIL_OTP_MAX_ATTEMPTS, EMAIL_OTP_RESEND_WAIT_SECONDS, verifyEmailOtpHash } from "@/lib/booking/email-otp";
import { BOOKING_UPLOAD_SESSION_COOKIE, verifyBookingUploadSession } from "@/lib/uploads/r2-private";

const requestSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  code: z.string().regex(/^\d{6}$/),
}).strict();
const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };

function getClientIp(request: Request) {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && isIP(realIp)) return realIp;
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwardedIp && isIP(forwardedIp) ? forwardedIp : "unknown";
}

function rateLimitResponse(retryAfter: number) {
  return NextResponse.json(
    { error: "Too many attempts. Request a new code before trying again.", retryAfter },
    { status: 429, headers: { ...noStoreHeaders, "Retry-After": String(retryAfter) } },
  );
}

export async function POST(request: Request) {
  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403, headers: noStoreHeaders });
  }
  if (request.headers.get("origin") !== requestOrigin) {
    return NextResponse.json({ error: "Cross-origin OTP requests are not allowed." }, { status: 403, headers: noStoreHeaders });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400, headers: noStoreHeaders });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email address and 6-digit code." }, { status: 400, headers: noStoreHeaders });
  }

  try {
    const cookieStore = await cookies();
    const session = verifyBookingUploadSession(cookieStore.get(BOOKING_UPLOAD_SESSION_COOKIE)?.value);
    if (!session) return NextResponse.json({ error: "Your booking session has expired. Restart verification." }, { status: 401, headers: noStoreHeaders });

    const { email, code } = parsed.data;
    const now = Date.now();
    const ip = getClientIp(request);
    const [emailLimit, ipLimit] = await Promise.all([
      consumeAuthRateLimit(`otp:verify:email:${email}`, { window: 15 * 60, max: 10 }),
      consumeAuthRateLimit(`otp:verify:ip:${ip}`, { window: 15 * 60, max: 20 }),
    ]);
    if (!emailLimit.allowed || !ipLimit.allowed) {
      return rateLimitResponse(Math.max(emailLimit.retryAfter ?? 0, ipLimit.retryAfter ?? 0, 1));
    }

    const [latestOtp] = await db.select({
      id: emailOtps.id,
      codeHash: emailOtps.codeHash,
      attempts: emailOtps.attempts,
      verifiedAt: emailOtps.verifiedAt,
      expiresAt: emailOtps.expiresAt,
    }).from(emailOtps).where(and(
      eq(emailOtps.bookingSessionId, session.sessionId),
      eq(emailOtps.email, email),
    )).orderBy(desc(emailOtps.createdAt)).limit(1);

    if (!latestOtp) return NextResponse.json({ error: "Request a verification code first." }, { status: 400, headers: noStoreHeaders });
    if (latestOtp.verifiedAt != null) return NextResponse.json({ verified: true }, { headers: noStoreHeaders });
    if (latestOtp.expiresAt <= now) return NextResponse.json({ error: "That code has expired. Request a new code." }, { status: 400, headers: noStoreHeaders });
    if (latestOtp.attempts >= EMAIL_OTP_MAX_ATTEMPTS) return rateLimitResponse(EMAIL_OTP_RESEND_WAIT_SECONDS);

    const [attempt] = await db.update(emailOtps)
      .set({ attempts: sql`${emailOtps.attempts} + 1` })
      .where(and(
        eq(emailOtps.id, latestOtp.id),
        isNull(emailOtps.verifiedAt),
        gt(emailOtps.expiresAt, now),
        lt(emailOtps.attempts, EMAIL_OTP_MAX_ATTEMPTS),
      ))
      .returning({ attempts: emailOtps.attempts, codeHash: emailOtps.codeHash });

    if (!attempt) return rateLimitResponse(EMAIL_OTP_RESEND_WAIT_SECONDS);
    if (!verifyEmailOtpHash(attempt.codeHash, session.sessionId, email, code)) {
      const attemptsRemaining = Math.max(0, EMAIL_OTP_MAX_ATTEMPTS - attempt.attempts);
      return NextResponse.json({ error: "That code is incorrect.", attemptsRemaining }, { status: 400, headers: noStoreHeaders });
    }

    const [verified] = await db.update(emailOtps).set({ verifiedAt: now }).where(and(
      eq(emailOtps.id, latestOtp.id),
      isNull(emailOtps.verifiedAt),
      gt(emailOtps.expiresAt, now),
    )).returning({ id: emailOtps.id });
    if (!verified) return NextResponse.json({ error: "Request a new verification code." }, { status: 409, headers: noStoreHeaders });

    return NextResponse.json({ verified: true }, { headers: noStoreHeaders });
  } catch {
    return NextResponse.json({ error: "Unable to verify the code right now." }, { status: 503, headers: noStoreHeaders });
  }
}
