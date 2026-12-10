import "server-only";
import { createHmac } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { authRateLimits } from "@/lib/db/schema";
import { env } from "@/lib/env";

export type RateLimitRule = { window: number; max: number };
export type RateLimitResult = { allowed: boolean; retryAfter: number | null };

const rateLimitSecret = (() => {
  const value = env.BETTER_AUTH_SECRET;
  if (!value || value === "generate-with-openssl-rand-base64-32") {
    throw new Error("Set a generated BETTER_AUTH_SECRET before using auth rate-limit storage.");
  }
  return value;
})();

const retentionMs = 24 * 60 * 60 * 1000;
let callsUntilPrune = 128;

function storageKey(key: string): string {
  return createHmac("sha256", rateLimitSecret)
    .update(key)
    .digest("hex");
}

/** D1-backed atomic sliding-window counter shared by all serverless instances. */
export async function consumeAuthRateLimit(key: string, rule: RateLimitRule): Promise<RateLimitResult> {
  const now = Date.now();
  const resetBefore = now - rule.window * 1_000;
  const [row] = await db
    .insert(authRateLimits)
    .values({ key: storageKey(key), count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: authRateLimits.key,
      set: {
        count: sql`CASE
          WHEN ${authRateLimits.lastRequest} <= ${resetBefore} THEN 1
          WHEN ${authRateLimits.count} < ${rule.max} THEN ${authRateLimits.count} + 1
          ELSE ${authRateLimits.count}
        END`,
        lastRequest: sql`CASE
          WHEN ${authRateLimits.lastRequest} <= ${resetBefore} OR ${authRateLimits.count} < ${rule.max} THEN ${now}
          ELSE ${authRateLimits.lastRequest}
        END`,
      },
    })
    .returning({ count: authRateLimits.count, lastRequest: authRateLimits.lastRequest });

  if (!row) throw new Error("Rate-limit storage did not return its updated counter.");

  callsUntilPrune -= 1;
  if (callsUntilPrune <= 0) {
    callsUntilPrune = 128;
    await db.delete(authRateLimits).where(lt(authRateLimits.lastRequest, now - retentionMs));
  }

  const allowed = row.count <= rule.max;
  return {
    allowed,
    retryAfter: allowed ? null : Math.max(1, Math.ceil((row.lastRequest + rule.window * 1_000 - now) / 1_000)),
  };
}
