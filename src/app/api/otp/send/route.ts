import { randomInt, randomUUID } from "node:crypto";
import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { isIP } from "node:net";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit-storage";
import { db } from "@/lib/db/client";
import { emailOtps } from "@/lib/db/schema";
import { env } from "@/lib/env";
import {
  EMAIL_OTP_LIFETIME_MS,
  EMAIL_OTP_MAX_ATTEMPTS,
  EMAIL_OTP_RESEND_WAIT_SECONDS,
  hashEmailOtp,
} from "@/lib/booking/email-otp";
import { BOOKING_UPLOAD_SESSION_COOKIE, verifyBookingUploadSession } from "@/lib/uploads/r2-private";

const requestSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
}).strict();
const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };

function getClientIp(request: Request) {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && isIP(realIp)) return realIp;
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwardedIp && isIP(forwardedIp) ? forwardedIp : "unknown";
}

function tooManyRequests(retryAfter: number) {
  return NextResponse.json(
    { error: "Please wait before requesting another code.", retryAfter },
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
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400, headers: noStoreHeaders });
  }
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    return NextResponse.json({ error: "Email verification is not available right now." }, { status: 503, headers: noStoreHeaders });
  }

  try {
    const cookieStore = await cookies();
    const session = verifyBookingUploadSession(cookieStore.get(BOOKING_UPLOAD_SESSION_COOKIE)?.value);
    if (!session) return NextResponse.json({ error: "Your booking session has expired. Restart verification." }, { status: 401, headers: noStoreHeaders });

    const email = parsed.data.email;
    const now = Date.now();
    const [latestOtp] = await db.select({
      id: emailOtps.id,
      attempts: emailOtps.attempts,
      verifiedAt: emailOtps.verifiedAt,
      createdAt: emailOtps.createdAt,
    }).from(emailOtps).where(and(
      eq(emailOtps.bookingSessionId, session.sessionId),
      eq(emailOtps.email, email),
    )).orderBy(desc(emailOtps.createdAt)).limit(1);

    if (latestOtp?.verifiedAt != null) {
      return NextResponse.json({ alreadyVerified: true }, { headers: noStoreHeaders });
    }
    if (latestOtp && latestOtp.attempts < EMAIL_OTP_MAX_ATTEMPTS && latestOtp.createdAt + EMAIL_OTP_RESEND_WAIT_SECONDS * 1000 > now) {
      return tooManyRequests(Math.max(1, Math.ceil((latestOtp.createdAt + EMAIL_OTP_RESEND_WAIT_SECONDS * 1000 - now) / 1000)));
    }

    const ip = getClientIp(request);
    const emailCooldown = await consumeAuthRateLimit(`otp:send:cooldown:email:${email}`, {
      window: EMAIL_OTP_RESEND_WAIT_SECONDS,
      max: 1,
    });
    if (!emailCooldown.allowed) return tooManyRequests(emailCooldown.retryAfter ?? EMAIL_OTP_RESEND_WAIT_SECONDS);

    const [emailLimit, ipLimit] = await Promise.all([
      consumeAuthRateLimit(`otp:send:hourly:email:${email}`, { window: 60 * 60, max: 5 }),
      consumeAuthRateLimit(`otp:send:hourly:ip:${ip}`, { window: 60 * 60, max: 10 }),
    ]);
    if (!emailLimit.allowed || !ipLimit.allowed) {
      return tooManyRequests(Math.max(emailLimit.retryAfter ?? 0, ipLimit.retryAfter ?? 0, 1));
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const otpId = randomUUID();
    const expiresAt = now + EMAIL_OTP_LIFETIME_MS;
    await db.insert(emailOtps).values({
      id: otpId,
      email,
      codeHash: hashEmailOtp(session.sessionId, email, code),
      bookingSessionId: session.sessionId,
      attempts: 0,
      expiresAt,
      createdAt: now,
    });

    let emailSent = false;
    try {
      const resend = new Resend(env.RESEND_API_KEY);
      const { error } = await resend.emails.send({
        from: env.EMAIL_FROM,
        to: [email],
        subject: "Your Kolkata Car Rental verification code",
        text: `Your email verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
        html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#121212"><h1 style="font-size:20px">Verify your email</h1><p>Enter this code to continue your booking:</p><p style="font-size:30px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p></div>`,
      });
      emailSent = !error;
    } catch {
      emailSent = false;
    }

    if (!emailSent) {
      await db.update(emailOtps).set({ attempts: EMAIL_OTP_MAX_ATTEMPTS }).where(eq(emailOtps.id, otpId));
      return NextResponse.json({ error: "Unable to send your verification code right now." }, { status: 503, headers: noStoreHeaders });
    }

    if (latestOtp && latestOtp.verifiedAt == null) {
      await db.update(emailOtps).set({ attempts: EMAIL_OTP_MAX_ATTEMPTS }).where(and(
        eq(emailOtps.id, latestOtp.id),
        isNull(emailOtps.verifiedAt),
        ne(emailOtps.id, otpId),
      ));
    }

    return NextResponse.json({ sent: true, expiresIn: EMAIL_OTP_LIFETIME_MS / 1000, resendAfter: EMAIL_OTP_RESEND_WAIT_SECONDS }, { headers: noStoreHeaders });
  } catch {
    return NextResponse.json({ error: "Unable to send your verification code right now." }, { status: 503, headers: noStoreHeaders });
  }
}
