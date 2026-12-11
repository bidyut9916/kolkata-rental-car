import { z } from "zod";
import { CLEANUP_OPTIONS } from "./cleanup-eligibility";

const optionIds = CLEANUP_OPTIONS.map(({ id }) => id) as [typeof CLEANUP_OPTIONS[number]["id"], ...typeof CLEANUP_OPTIONS[number]["id"][]];

export const cleanupPreviewSchema = z.object({
  version: z.literal(1),
  optionId: z.enum(optionIds),
  generatedAt: z.number().int().nonnegative(),
  retentionMonths: z.number().int().min(12).max(24),
  eligibleCount: z.number().int().nonnegative(),
  selectedCustomerCount: z.number().int().nonnegative(),
  excludedCustomerCount: z.number().int().nonnegative(),
  selectedCustomers: z.array(z.object({
    id: z.string(),
    name: z.string(),
    lastActivityAt: z.number().int().nonnegative(),
    bookingCount: z.number().int().nonnegative(),
    estimatedD1Rows: z.number().int().nonnegative(),
    estimatedD1Bytes: z.number().int().nonnegative().nullable(),
    bookings: z.array(z.object({
      bookingRef: z.string(),
      status: z.string(),
      startAt: z.number().int().nonnegative(),
      endAt: z.number().int().nonnegative(),
      paymentStatus: z.string(),
      totalAmount: z.number().int().nonnegative(),
      amountReceived: z.number().int().nonnegative(),
    })),
    files: z.array(z.object({
      bookingRef: z.string(),
      type: z.string(),
      sizeBytes: z.number().int().nonnegative(),
      createdAt: z.number().int().nonnegative(),
    })),
  })),
  excludedCustomers: z.array(z.object({
    id: z.string(),
    name: z.string(),
    lastActivityAt: z.number().int().nonnegative(),
    bookingCount: z.number().int().nonnegative(),
    reasons: z.array(z.string()),
  })),
  estimatedR2Bytes: z.number().int().nonnegative(),
  estimatedD1Bytes: z.number().int().nonnegative().nullable(),
  estimatedTotalBytes: z.number().int().nonnegative().nullable(),
  d1RowsToRemove: z.number().int().nonnegative(),
  filesToRemove: z.number().int().nonnegative(),
  publicBlobFilesAffected: z.literal(0),
  manifest: z.object({
    customerIds: z.array(z.string()),
    bookingIds: z.array(z.string()),
    r2Files: z.array(z.object({ key: z.string(), sizeBytes: z.number().int().nonnegative() })),
  }),
}).strict();

export type CleanupPreviewData = z.infer<typeof cleanupPreviewSchema>;
export type CleanupPreviewView = Omit<CleanupPreviewData, "manifest">;
