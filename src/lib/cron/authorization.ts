import "server-only";

import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

export type CronAuthorization = "authorized" | "unauthorized" | "not_configured";

export function authorizeCronRequest(request: Request): CronAuthorization {
  const secret = env.CRON_SECRET;
  if (!secret) return "not_configured";
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  return received.length === expected.length && timingSafeEqual(received, expected) ? "authorized" : "unauthorized";
}
