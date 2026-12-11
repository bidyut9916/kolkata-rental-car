"use server";

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { handoverPhotos, siteSettings } from "@/lib/db/app-schema";
import { revalidatePublicHomepage } from "@/lib/public/revalidation";

export type HandoverActionState = { error?: string; success?: string };
export const initialHandoverActionState: HandoverActionState = {};

const handoverSchema = z.object({
  id: z.string().uuid().or(z.literal("")),
  customerName: z.string().trim().min(2).max(120),
  carName: z.string().trim().min(2).max(120),
  customerPhotoUrl: z.string().url().startsWith("https://"),
  carPhotoUrl: z.string().url().startsWith("https://"),
  caption: z.string().trim().max(500),
  permissionConfirmed: z.boolean(),
  enabled: z.enum(["true", "false"]).transform((value) => value === "true"),
  sortOrder: z.coerce.number().int().safe().min(0).max(100_000),
}).strict();

export async function saveHandover(_previousState: HandoverActionState, formData: FormData): Promise<HandoverActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsed = handoverSchema.safeParse({
    id: formData.get("handoverId"),
    customerName: formData.get("customerName"),
    carName: formData.get("carName"),
    customerPhotoUrl: formData.get("customerPhotoUrl"),
    carPhotoUrl: formData.get("carPhotoUrl"),
    caption: formData.get("caption"),
    permissionConfirmed: formData.get("permissionConfirmed") === "true",
    enabled: formData.get("enabled"),
    sortOrder: formData.get("sortOrder"),
  });
  if (!parsed.success) return { error: "Check the names, both photos, caption, permission, visibility, and order." };
  const input = parsed.data;
  if (input.enabled && !input.permissionConfirmed) return { error: "Get customer permission before enabling a handover photo." };
  const id = input.id || randomUUID();
  const values = {
    customerName: input.customerName,
    carName: input.carName,
    customerPhotoUrl: input.customerPhotoUrl,
    carPhotoUrl: input.carPhotoUrl,
    caption: input.caption || null,
    permissionConfirmed: input.permissionConfirmed,
    isEnabled: input.enabled,
    sortOrder: input.sortOrder,
  };

  try {
    if (input.id) {
      const [existing] = await db.select({ id: handoverPhotos.id }).from(handoverPhotos).where(eq(handoverPhotos.id, id)).limit(1);
      if (!existing) return { error: "This handover entry could not be found. Refresh the page and try again." };
      await db.update(handoverPhotos).set(values).where(eq(handoverPhotos.id, id));
    } else {
      await db.insert(handoverPhotos).values({ id, ...values });
    }
    await recordAdminAuditEvent(requestHeaders, {
      action: input.id ? "handover.updated" : "handover.created",
      targetType: "handover_photo",
      targetId: id,
      details: { enabled: input.enabled, permissionConfirmed: input.permissionConfirmed, sortOrder: input.sortOrder },
    });
    revalidatePublicHomepage();
    revalidatePath("/admin/content/handovers");
    return { success: input.id ? "Handover entry saved." : "Handover entry added." };
  } catch {
    return { error: "The handover entry could not be saved. Please try again." };
  }
}

export async function deleteHandover(_previousState: HandoverActionState, formData: FormData): Promise<HandoverActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsedId = z.string().uuid().safeParse(formData.get("handoverId"));
  if (!parsedId.success) return { error: "This handover entry could not be found." };
  try {
    const [existing] = await db.select({ id: handoverPhotos.id }).from(handoverPhotos).where(eq(handoverPhotos.id, parsedId.data)).limit(1);
    if (!existing) return { error: "This handover entry could not be found. Refresh the page and try again." };
    await db.delete(handoverPhotos).where(eq(handoverPhotos.id, parsedId.data));
    await recordAdminAuditEvent(requestHeaders, { action: "handover.deleted", targetType: "handover_photo", targetId: parsedId.data });
    revalidatePublicHomepage();
    revalidatePath("/admin/content/handovers");
    return { success: "Handover entry deleted." };
  } catch {
    return { error: "The handover entry could not be deleted. Please try again." };
  }
}

export async function saveHandoverSection(_previousState: HandoverActionState, formData: FormData): Promise<HandoverActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const enabled = z.boolean().parse(formData.get("enabled") === "true");
  try {
    await db.insert(siteSettings).values({ key: "handovers_enabled", valueJson: enabled }).onConflictDoUpdate({
      target: siteSettings.key,
      set: { valueJson: enabled },
    });
    await recordAdminAuditEvent(requestHeaders, { action: "handover_section.updated", targetType: "site_setting", targetId: "handovers_enabled", details: { enabled } });
    revalidatePublicHomepage();
    revalidatePath("/admin/content/handovers");
    return { success: `Handover section ${enabled ? "enabled" : "disabled"}.` };
  } catch {
    return { error: "Handover section setting could not be saved. Please try again." };
  }
}
