"use server";

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { bookingStops } from "@/lib/db/app-schema";
import { revalidatePublicHomepage } from "@/lib/public/revalidation";

export type BookingStopActionState = { error?: string; success?: string };
export const initialBookingStopActionState: BookingStopActionState = {};

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});

function kolkataDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function startOfKolkataDate(value: string) {
  return Date.parse(`${value}T00:00:00+05:30`);
}

function dayAfterKolkataDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return startOfKolkataDate(date.toISOString().slice(0, 10));
}

const createStopSchema = z.object({
  startDate: dateOnly,
  endDate: dateOnly,
  reason: z.string().trim().max(300),
}).strict().refine(({ startDate, endDate }) => startDate >= kolkataDate() && endDate >= startDate, {
  message: "Choose a start date from today and an end date on or after it.",
});

export async function createBookingStop(_previousState: BookingStopActionState, formData: FormData): Promise<BookingStopActionState> {
  const requestHeaders = await headers();
  const session = await requireAdminPageSession(requestHeaders);
  const parsed = createStopSchema.safeParse({
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return { error: "Choose a valid start date from today, an end date on or after it, and an optional public reason." };
  const input = parsed.data;
  const id = randomUUID();
  const startAt = startOfKolkataDate(input.startDate);
  const endAt = dayAfterKolkataDate(input.endDate);
  if (!Number.isSafeInteger(startAt) || !Number.isSafeInteger(endAt) || endAt <= startAt) {
    return { error: "That booking stop date range is not supported." };
  }
  try {
    await db.insert(bookingStops).values({
      id,
      startAt,
      endAt,
      reason: input.reason || "Bookings are temporarily unavailable during this period.",
      isActive: true,
      createdBy: session.user.id,
    });
    await recordAdminAuditEvent(requestHeaders, {
      action: "booking_stop.created",
      targetType: "booking_stop",
      targetId: id,
      details: { startAt, endAt },
    });
    revalidatePublicHomepage();
    revalidatePath("/book");
    revalidatePath("/admin/stop-bookings");
    return { success: "Booking stop scheduled. New bookings for overlapping dates are blocked." };
  } catch {
    return { error: "The booking stop could not be saved. Please try again." };
  }
}

export async function setBookingStopActive(_previousState: BookingStopActionState, formData: FormData): Promise<BookingStopActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsed = z.object({ id: z.string().uuid(), active: z.enum(["true", "false"]) }).strict().safeParse({
    id: formData.get("stopId"),
    active: formData.get("active"),
  });
  if (!parsed.success) return { error: "This booking stop could not be found." };
  const isActive = parsed.data.active === "true";
  try {
    const [existing] = await db.select({ id: bookingStops.id }).from(bookingStops).where(eq(bookingStops.id, parsed.data.id)).limit(1);
    if (!existing) return { error: "This booking stop could not be found. Refresh the page and try again." };
    await db.update(bookingStops).set({ isActive }).where(eq(bookingStops.id, parsed.data.id));
    await recordAdminAuditEvent(requestHeaders, {
      action: isActive ? "booking_stop.activated" : "booking_stop.deactivated",
      targetType: "booking_stop",
      targetId: parsed.data.id,
    });
    revalidatePublicHomepage();
    revalidatePath("/book");
    revalidatePath("/admin/stop-bookings");
    return { success: `Booking stop ${isActive ? "activated" : "deactivated"}.` };
  } catch {
    return { error: "The booking stop could not be changed. Please try again." };
  }
}
