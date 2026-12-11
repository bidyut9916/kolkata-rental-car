import { z } from "zod";

const optionalString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().optional(),
);
const optionalPositiveNumber = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.coerce.number().positive().optional(),
);

export const serverEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  APP_TIMEZONE: z.string().default("Asia/Kolkata"),
  BETTER_AUTH_SECRET: optionalString,
  BETTER_AUTH_URL: z.string().url().default("http://localhost:3000"),
  SETUP_TOKEN: optionalString,
  CF_ACCOUNT_ID: optionalString,
  CF_D1_DATABASE_ID: optionalString,
  CF_API_TOKEN: optionalString,
  R2_ACCOUNT_ID: optionalString,
  R2_ACCESS_KEY_ID: optionalString,
  R2_SECRET_ACCESS_KEY: optionalString,
  R2_BUCKET: z.string().default("customer-docs"),
  BOOKING_SESSION_SECRET: optionalString.pipe(z.string().min(32).optional()),
  BLOB_READ_WRITE_TOKEN: optionalString,
  VERCEL_API_TOKEN: optionalString,
  RESEND_API_KEY: optionalString,
  EMAIL_FROM: optionalString,
  ADMIN_NOTIFY_EMAIL: optionalString,
  RAZORPAY_KEY_ID: optionalString,
  RAZORPAY_KEY_SECRET: optionalString,
  RAZORPAY_WEBHOOK_SECRET: optionalString,
  STORAGE_WARN_PERCENT: z.coerce.number().int().min(1).max(100).default(75),
  CUSTOMER_RETENTION_MONTHS: z.coerce.number().int().min(12).max(24).default(24),
  R2_FREE_LIMIT_GB: optionalPositiveNumber,
  D1_FREE_LIMIT_GB: optionalPositiveNumber,
  BLOB_LIMIT_GB: optionalPositiveNumber,
  CRON_SECRET: optionalString,
});
