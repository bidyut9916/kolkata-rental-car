"use server";

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { cars, serviceBlocks } from "@/lib/db/app-schema";

export type ServiceBlockActionState = { error?: string; success?: string };
export const initialServiceBlockActionState: ServiceBlockActionState = {};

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

const serviceBlockSchema = z.object({
  carId: z.string().uuid(),
  startDate: dateOnly,
  completionDate: dateOnly,
  reason: z.string().trim().min(2).max(500),
  customerMessage: z.string().trim().max(300),
}).strict().refine(({ startDate, completionDate }) => startDate >= kolkataDate() && completionDate >= startDate, {
  message: "Choose a start date from today and a completion date on or after it.",
});

export async function createServiceBlock(_previousState: ServiceBlockActionState, formData: FormData): Promise<ServiceBlockActionState> {
  const requestHeaders = await headers();
  const session = await requireAdminPageSession(requestHeaders);
  const parsed = serviceBlockSchema.safeParse({
    carId: formData.get("carId"),
    startDate: formData.get("startDate"),
    completionDate: formData.get("completionDate"),
    reason: formData.get("reason"),
    customerMessage: formData.get("customerMessage"),
  });
  if (!parsed.success) return { error: "Choose a car, valid Kolkata service dates, and a reason." };
  const input = parsed.data;
  const [car] = await db.select({ id: cars.id }).from(cars).where(eq(cars.id, input.carId)).limit(1);
  if (!car) return { error: "That car could not be found. Refresh the page and try again." };
  const startAt = startOfKolkataDate(input.startDate);
  const endAt = dayAfterKolkataDate(input.completionDate);
  if (!Number.isSafeInteger(startAt) || !Number.isSafeInteger(endAt) || endAt <= startAt) {
    return { error: "That service period is not supported." };
  }
  const id = randomUUID();
  const status = startAt <= new Date().getTime() ? "active" : "scheduled";
  try {
    await db.insert(serviceBlocks).values({
      id,
      carId: input.carId,
      startAt,
      endAt,
      reason: input.reason,
      customerMessage: input.customerMessage || null,
      status,
      endedEarlyAt: null,
      createdBy: session.user.id,
    });
    await recordAdminAuditEvent(requestHeaders, {
      action: "service_block.created",
      targetType: "service_block",
      targetId: id,
      details: { carId: input.carId, startAt, endAt, status },
    });
    revalidatePath("/admin/no-service");
    revalidatePath("/admin");
    return { success: "Car service period scheduled. Availability checks will block overlapping dates." };
  } catch {
    return { error: "The car service period could not be saved. Please try again." };
  }
}

export async function updateServiceCompletionDate(_previousState: ServiceBlockActionState, formData: FormData): Promise<ServiceBlockActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsed = z.object({ id: z.string().uuid(), completionDate: dateOnly })
    .strict().safeParse({ id: formData.get("serviceBlockId"), completionDate: formData.get("completionDate") });
  if (!parsed.success || parsed.data.completionDate < kolkataDate()) {
    return { error: "Choose a valid completion date from today onward." };
  }
  const [existing] = await db.select({
    id: serviceBlocks.id,
    startAt: serviceBlocks.startAt,
    status: serviceBlocks.status,
    endedEarlyAt: serviceBlocks.endedEarlyAt,
  }).from(serviceBlocks).where(eq(serviceBlocks.id, parsed.data.id)).limit(1);
  if (!existing) return { error: "This service period could not be found." };
  if ((existing.status !== "scheduled" && existing.status !== "active") || existing.endedEarlyAt != null) {
    return { error: "Only scheduled or active service periods can be changed." };
  }
  const endAt = dayAfterKolkataDate(parsed.data.completionDate);
  if (!Number.isSafeInteger(endAt) || endAt <= existing.startAt) return { error: "The completion date must be on or after the service start date." };
  try {
    await db.update(serviceBlocks).set({ endAt }).where(eq(serviceBlocks.id, existing.id));
    await recordAdminAuditEvent(requestHeaders, {
      action: "service_block.completion_date_changed",
      targetType: "service_block",
      targetId: existing.id,
      details: { endAt },
    });
    revalidatePath("/admin/no-service");
    revalidatePath("/admin");
    return { success: "Expected completion date updated." };
  } catch {
    return { error: "The completion date could not be updated. Please try again." };
  }
}

export async function endServiceEarly(_previousState: ServiceBlockActionState, formData: FormData): Promise<ServiceBlockActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsedId = z.string().uuid().safeParse(formData.get("serviceBlockId"));
  if (!parsedId.success) return { error: "This service period could not be found." };
  const [existing] = await db.select({
    id: serviceBlocks.id,
    startAt: serviceBlocks.startAt,
    endAt: serviceBlocks.endAt,
    endedEarlyAt: serviceBlocks.endedEarlyAt,
    status: serviceBlocks.status,
  }).from(serviceBlocks).where(eq(serviceBlocks.id, parsedId.data)).limit(1);
  if (!existing) return { error: "This service period could not be found." };
  const now = new Date().getTime();
  const effectiveEnd = existing.endedEarlyAt == null ? existing.endAt : Math.min(existing.endAt, existing.endedEarlyAt);
  if ((existing.status !== "scheduled" && existing.status !== "active") || existing.startAt > now || effectiveEnd <= now) {
    return { error: "Only a service period currently in progress can be ended early." };
  }
  try {
    await db.update(serviceBlocks).set({ status: "ended", endedEarlyAt: now }).where(eq(serviceBlocks.id, existing.id));
    await recordAdminAuditEvent(requestHeaders, {
      action: "service_block.ended_early",
      targetType: "service_block",
      targetId: existing.id,
      details: { endedAt: now },
    });
    revalidatePath("/admin/no-service");
    revalidatePath("/admin");
    return { success: "Service ended. The car is available again outside any other blocks or bookings." };
  } catch {
    return { error: "The service period could not be ended. Please try again." };
  }
}
