"use server";

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { reviewSummary, reviews } from "@/lib/db/app-schema";
import { revalidatePublicHomepage } from "@/lib/public/revalidation";

export type ReviewActionState = { error?: string; success?: string };
export const initialReviewActionState: ReviewActionState = {};

const reviewSchema = z.object({
  id: z.string().uuid().or(z.literal("")),
  name: z.string().trim().min(2).max(120),
  rating: z.coerce.number().finite().min(0).max(5),
  text: z.string().trim().min(5).max(3000),
  reviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
  }),
  rentedCar: z.string().trim().max(120),
  avatarUrl: z.union([z.string().url().startsWith("https://"), z.literal("")]),
  googleUrl: z.union([z.string().url().startsWith("https://"), z.literal("")]),
  screenshotUrl: z.union([z.string().url().startsWith("https://"), z.literal("")]),
  sortOrder: z.coerce.number().int().safe().min(0).max(100_000),
  enabled: z.enum(["true", "false"]).transform((value) => value === "true"),
}).strict();

export async function saveReview(_previousState: ReviewActionState, formData: FormData): Promise<ReviewActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsed = reviewSchema.safeParse({
    id: formData.get("reviewId"),
    name: formData.get("name"),
    rating: formData.get("rating"),
    text: formData.get("text"),
    reviewDate: formData.get("reviewDate"),
    rentedCar: formData.get("rentedCar"),
    avatarUrl: formData.get("avatarUrl"),
    googleUrl: formData.get("googleUrl"),
    screenshotUrl: formData.get("screenshotUrl"),
    sortOrder: formData.get("sortOrder"),
    enabled: formData.get("enabled"),
  });
  if (!parsed.success) return { error: "Check the reviewer, rating, date, links, order, and visibility fields." };
  const input = parsed.data;
  const id = input.id || randomUUID();
  const values = {
    name: input.name,
    avatarUrl: input.avatarUrl || null,
    rating: input.rating,
    text: input.text,
    reviewDate: new Date(`${input.reviewDate}T00:00:00.000Z`).getTime(),
    rentedCar: input.rentedCar || null,
    googleUrl: input.googleUrl || null,
    screenshotUrl: input.screenshotUrl || null,
    sortOrder: input.sortOrder,
    isEnabled: input.enabled,
  };

  try {
    if (input.id) {
      const [existing] = await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.id, id)).limit(1);
      if (!existing) return { error: "This review could not be found. Refresh the page and try again." };
      await db.update(reviews).set(values).where(eq(reviews.id, id));
    } else {
      await db.insert(reviews).values({ id, ...values });
    }
    await recordAdminAuditEvent(requestHeaders, {
      action: input.id ? "review.updated" : "review.created",
      targetType: "review",
      targetId: id,
      details: { enabled: input.enabled, sortOrder: input.sortOrder },
    });
    revalidatePublicHomepage();
    revalidatePath("/admin/content/reviews");
    return { success: input.id ? "Review saved." : "Review added." };
  } catch {
    return { error: "The review could not be saved. Please try again." };
  }
}

export async function deleteReview(_previousState: ReviewActionState, formData: FormData): Promise<ReviewActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsedId = z.string().uuid().safeParse(formData.get("reviewId"));
  if (!parsedId.success) return { error: "This review could not be found." };
  try {
    const [existing] = await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.id, parsedId.data)).limit(1);
    if (!existing) return { error: "This review could not be found. Refresh the page and try again." };
    await db.delete(reviews).where(eq(reviews.id, parsedId.data));
    await recordAdminAuditEvent(requestHeaders, { action: "review.deleted", targetType: "review", targetId: parsedId.data });
    revalidatePublicHomepage();
    revalidatePath("/admin/content/reviews");
    return { success: "Review deleted." };
  } catch {
    return { error: "The review could not be deleted. Please try again." };
  }
}

const summarySchema = z.object({
  avgRating: z.coerce.number().finite().min(0).max(5),
  reviewCount: z.coerce.number().int().safe().min(0).max(100_000_000),
  writeReviewUrl: z.string().url().startsWith("https://").or(z.literal("")),
  readAllUrl: z.string().url().startsWith("https://").or(z.literal("")),
  mode: z.enum(["manual", "computed"]),
}).strict();

export async function saveReviewSummary(_previousState: ReviewActionState, formData: FormData): Promise<ReviewActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsed = summarySchema.safeParse({
    avgRating: formData.get("avgRating"),
    reviewCount: formData.get("reviewCount"),
    writeReviewUrl: formData.get("writeReviewUrl"),
    readAllUrl: formData.get("readAllUrl"),
    mode: formData.get("mode"),
  });
  if (!parsed.success) return { error: "Enter a rating from 0 to 5, a nonnegative count, valid HTTPS links, and a summary mode." };
  const input = parsed.data;
  try {
    await db.insert(reviewSummary).values({
      id: 1,
      avgRating: input.avgRating,
      reviewCount: input.reviewCount,
      writeReviewUrl: input.writeReviewUrl || null,
      readAllUrl: input.readAllUrl || null,
      mode: input.mode,
    }).onConflictDoUpdate({
      target: reviewSummary.id,
      set: {
        avgRating: input.avgRating,
        reviewCount: input.reviewCount,
        writeReviewUrl: input.writeReviewUrl || null,
        readAllUrl: input.readAllUrl || null,
        mode: input.mode,
      },
    });
    await recordAdminAuditEvent(requestHeaders, { action: "review_summary.updated", targetType: "review_summary", targetId: "1", details: { mode: input.mode } });
    revalidatePublicHomepage();
    revalidatePath("/admin/content/reviews");
    return { success: "Review summary settings saved." };
  } catch {
    return { error: "Review summary settings could not be saved. Please try again." };
  }
}
