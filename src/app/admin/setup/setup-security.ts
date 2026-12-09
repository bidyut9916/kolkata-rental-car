import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export const setupCookieName = "kcr_setup_authorized";
export const setupCookiePath = "/admin/setup";
export const setupCookieMaxAge = 10 * 60;

export function equalSecret(actual: string, expected: string): boolean {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

export function setupCookieValue(token: string): string {
  return createHmac("sha256", token).update("kolkata-car-rental:first-admin-setup:v1").digest("hex");
}
