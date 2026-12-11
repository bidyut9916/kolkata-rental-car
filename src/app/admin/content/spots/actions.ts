"use server";

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { siteSettings, spots } from "@/lib/db/app-schema";
import { revalidatePublicHomepage } from "@/lib/public/revalidation";

export type SpotActionState = { error?: string; success?: string };
export const initialSpotActionState: SpotActionState = {};

const optionalHttpsUrl = z.preprocess((value) => value === "" ? null : value,
  z.string().url().startsWith("https://").nullable());
const optionalDistance = z.preprocess((value) => value === "" || value == null ? null : Number(value),
  z.number().finite().min(0.1).max(10_000).nullable());

const spotSchema = z.object({
  id: z.string().uuid().or(z.literal("")),
  name: z.string().trim().min(2).max(120),
  imageUrl: z.string().url().startsWith("https://"),
  description: z.string().trim().min(10).max(2000),
  fromLabel: z.string().trim().min(2).max(120),
  toLabel: z.string().trim().min(2).max(120),
  distanceKm: optionalDistance,
  mapsUrl: optionalHttpsUrl,
  enabled: z.enum(["true", "false"]).transform((value) => value === "true"),
  sortOrder: z.coerce.number().int().safe().min(0).max(100_000),
}).strict();

export async function saveSpot(_previousState: SpotActionState, formData: FormData): Promise<SpotActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsed = spotSchema.safeParse({
    id: formData.get("spotId"),
    name: formData.get("name"),
    imageUrl: formData.get("imageUrl"),
    description: formData.get("description"),
    fromLabel: formData.get("fromLabel"),
    toLabel: formData.get("toLabel"),
    distanceKm: formData.get("distanceKm"),
    mapsUrl: formData.get("mapsUrl"),
    enabled: formData.get("enabled"),
    sortOrder: formData.get("sortOrder"),
  });
  if (!parsed.success) return { error: "Check the spot name, image, description, route, distance, links, and display order." };
  const input = parsed.data;
  const id = input.id || randomUUID();
  const values = {
    name: input.name,
    imageUrl: input.imageUrl,
    description: input.description,
    fromLabel: input.fromLabel,
    toLabel: input.toLabel,
    distanceKm: input.distanceKm,
    mapsUrl: input.mapsUrl,
    isEnabled: input.enabled,
    sortOrder: input.sortOrder,
  };
  try {
    if (input.id) {
      const [existing] = await db.select({ id: spots.id }).from(spots).where(eq(spots.id, id)).limit(1);
      if (!existing) return { error: "This spot could not be found. Refresh the page and try again." };
      await db.update(spots).set(values).where(eq(spots.id, id));
    } else {
      await db.insert(spots).values({ id, ...values });
    }
    await recordAdminAuditEvent(requestHeaders, {
      action: input.id ? "spot.updated" : "spot.created",
      targetType: "spot",
      targetId: id,
      details: { enabled: input.enabled, sortOrder: input.sortOrder },
    });
    revalidatePublicHomepage();
    revalidatePath("/admin/content/spots");
    return { success: input.id ? "Spot saved." : "Spot added." };
  } catch {
    return { error: "The spot could not be saved. Please try again." };
  }
}

export async function deleteSpot(_previousState: SpotActionState, formData: FormData): Promise<SpotActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsedId = z.string().uuid().safeParse(formData.get("spotId"));
  if (!parsedId.success) return { error: "This spot could not be found." };
  try {
    const [existing] = await db.select({ id: spots.id }).from(spots).where(eq(spots.id, parsedId.data)).limit(1);
    if (!existing) return { error: "This spot could not be found. Refresh the page and try again." };
    await db.delete(spots).where(eq(spots.id, parsedId.data));
    await recordAdminAuditEvent(requestHeaders, { action: "spot.deleted", targetType: "spot", targetId: parsedId.data });
    revalidatePublicHomepage();
    revalidatePath("/admin/content/spots");
    return { success: "Spot deleted." };
  } catch {
    return { error: "The spot could not be deleted. Please try again." };
  }
}

export async function saveSpotsSection(_previousState: SpotActionState, formData: FormData): Promise<SpotActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsedEnabled = z.literal("true").nullable().safeParse(formData.get("enabled"));
  if (!parsedEnabled.success) return { error: "Choose whether the famous spots section is enabled." };
  const enabled = parsedEnabled.data === "true";
  try {
    await db.insert(siteSettings).values({ key: "spots_enabled", valueJson: enabled }).onConflictDoUpdate({
      target: siteSettings.key,
      set: { valueJson: enabled },
    });
    await recordAdminAuditEvent(requestHeaders, { action: "spots_section.updated", targetType: "site_setting", targetId: "spots_enabled", details: { enabled } });
    revalidatePublicHomepage();
    revalidatePath("/admin/content/spots");
    return { success: `Famous spots section ${enabled ? "enabled" : "disabled"}.` };
  } catch {
    return { error: "The famous spots section setting could not be saved. Please try again." };
  }
}
