import "server-only";
import { createHmac } from "node:crypto";
import { getIP } from "better-auth/api";
import { betterAuth } from "better-auth";
import type { BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import { z } from "zod";
import { db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { env } from "@/lib/env";
import { adminRoleSchema } from "@/lib/auth/roles";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit-storage";

const secret = env.BETTER_AUTH_SECRET;
if (!secret || secret === "generate-with-openssl-rand-base64-32") {
  throw new Error("Set a generated BETTER_AUTH_SECRET before using Better Auth.");
}
const authSecret = secret;

const clientIpOptions = {
  advanced: { ipAddress: { ipAddressHeaders: ["x-forwarded-for"] } },
} satisfies BetterAuthOptions;
const loginWindow = 15 * 60;
const loginMaxAttempts = 5;

async function credentialLoginRateLimit(request: Request) {
  const payload = await request.clone().json().catch(() => null) as { email?: unknown } | null;
  const email = z.string().trim().email().safeParse(payload?.email);
  if (!email.success) return { window: loginWindow, max: loginMaxAttempts };

  const ip = getIP(request, clientIpOptions) ?? "no-client-ip";
  const bucket = createHmac("sha256", authSecret)
    .update(`${ip}\u0000${email.data.toLowerCase()}`)
    .digest("hex");
  const result = await consumeAuthRateLimit(`admin-login-account:${bucket}`, {
    window: loginWindow,
    max: loginMaxAttempts,
  });

  // Better Auth's IP/path limiter turns a zero-limit rule into a 429 response.
  return result.allowed
    ? { window: loginWindow, max: loginMaxAttempts }
    : { window: loginWindow, max: 0 };
}

export const auth = betterAuth({
  appName: "Kolkata Car Rental",
  baseURL: env.BETTER_AUTH_URL,
  secret: authSecret,
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },
  plugins: [
    twoFactor({
      issuer: "Kolkata Car Rental",
      accountLockout: { enabled: true, maxFailedAttempts: 5, durationSeconds: loginWindow },
    }),
  ],
  advanced: clientIpOptions.advanced,
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": credentialLoginRateLimit,
      "/two-factor/*": { window: loginWindow, max: loginMaxAttempts },
    },
    customStorage: { consume: consumeAuthRateLimit },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
        input: false,
        validator: { input: adminRoleSchema, output: adminRoleSchema },
      },
    },
  },
});
