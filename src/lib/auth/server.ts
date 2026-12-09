import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import { db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { env } from "@/lib/env";
import { adminRoleSchema } from "@/lib/auth/roles";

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
  plugins: [twoFactor({ issuer: "Kolkata Car Rental" })],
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
