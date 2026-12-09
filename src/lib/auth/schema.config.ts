import { betterAuth } from "better-auth";
import { twoFactor } from "better-auth/plugins";
import { adminRoleSchema } from "./roles";

/** Schema-generation config; runtime auth options are implemented in task 1.3. */
export const auth = betterAuth({
  appName: "Kolkata Car Rental",
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET ?? "schema-generator-only-not-a-real-secret-key",
  emailAndPassword: { enabled: true },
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
  plugins: [twoFactor({ issuer: "Kolkata Car Rental" })],
});
