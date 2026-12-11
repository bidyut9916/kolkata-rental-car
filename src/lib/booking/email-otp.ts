import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

export const EMAIL_OTP_LENGTH = 6;
export const EMAIL_OTP_LIFETIME_MS = 10 * 60 * 1000;
export const EMAIL_OTP_MAX_ATTEMPTS = 5;
export const EMAIL_OTP_RESEND_WAIT_SECONDS = 60;

function otpSecret() {
  if (!env.BOOKING_SESSION_SECRET) throw new Error("Booking sessions are not configured.");
  return env.BOOKING_SESSION_SECRET;
}

export function hashEmailOtp(sessionId: string, email: string, code: string) {
  return createHmac("sha256", otpSecret())
    .update(`email-otp:v1:${sessionId}:${email}:${code}`)
    .digest("hex");
}

export function verifyEmailOtpHash(expectedHash: string, sessionId: string, email: string, code: string) {
  const expected = Buffer.from(expectedHash, "hex");
  const supplied = Buffer.from(hashEmailOtp(sessionId, email, code), "hex");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}
