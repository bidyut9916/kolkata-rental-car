import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { env } from "@/lib/env";

const secret = env.BETTER_AUTH_SECRET;
if (!secret || secret === "generate-with-openssl-rand-base64-32") {
  throw new Error("Set a generated BETTER_AUTH_SECRET before using Better Auth.");
}

export const auth = betterAuth({
  appName: "Kolkata Car Rental",
  baseURL: env.BETTER_AUTH_URL,
  secret,
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },
  user: {
    additionalFields: {
      role: { type: "string", required: true, input: false },
    },
  },
});
