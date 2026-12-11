"use server";

import { randomUUID } from "node:crypto";
import { count, eq, or } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { bookings, locations } from "@/lib/db/app-schema";
import { locationSchema } from "@/lib/locations/location-validation";
import { revalidatePublicHomepage } from "@/lib/public/revalidation";
import { createTermsRevisionDraft } from "@/lib/terms/revision-drafts";

export type LocationFormState = { error?: string };
export const initialLocationFormState: LocationFormState = {};

export async function setLocationActive(formData: FormData): Promise<void> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsed = z.object({ id: z.string().uuid(), active: z.enum(["true", "false"]) }).safeParse({
    id: formData.get("locationId"), active: formData.get("active"),
  });
  if (!parsed.success) throw new Error("This pickup location could not be found.");
  const [existing] = await db.select({ id: locations.id }).from(locations).where(eq(locations.id, parsed.data.id)).limit(1);
  if (!existing) throw new Error("This pickup location could not be found.");
  const isActive = parsed.data.active === "true";
  await db.update(locations).set({ isActive }).where(eq(locations.id, parsed.data.id));
  await recordAdminAuditEvent(requestHeaders, {
    action: isActive ? "location.activated" : "location.deactivated",
    targetType: "location", targetId: parsed.data.id,
  });
  revalidatePublicHomepage();
  redirect("/admin/locations");
}

export async function removeLocation(formData: FormData): Promise<void> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsedId = z.string().uuid().safeParse(formData.get("locationId"));
  if (!parsedId.success) throw new Error("This pickup location could not be found.");
  const id = parsedId.data;
  const [existing] = await db.select({ id: locations.id }).from(locations).where(eq(locations.id, id)).limit(1);
  if (!existing) throw new Error("This pickup location could not be found.");
  const [referenceCount] = await db.select({ total: count() }).from(bookings).where(
    or(eq(bookings.pickupLocationId, id), eq(bookings.dropLocationId, id)),
  );

  if ((referenceCount?.total ?? 0) > 0) {
    await db.update(locations).set({ isActive: false }).where(eq(locations.id, id));
    await recordAdminAuditEvent(requestHeaders, { action: "location.deactivated_for_bookings", targetType: "location", targetId: id });
  } else {
    let deactivated = false;
    try {
      await db.delete(locations).where(eq(locations.id, id));
    } catch {
      // A booking may have referenced this location after the count; preserve it and hide it.
      await db.update(locations).set({ isActive: false }).where(eq(locations.id, id));
      deactivated = true;
    }
    await recordAdminAuditEvent(requestHeaders, {
      action: deactivated ? "location.deactivated_for_bookings" : "location.deleted",
      targetType: "location", targetId: id,
    });
  }
  revalidatePublicHomepage();
  redirect("/admin/locations");
}

function parseLocation(formData: FormData) {
  return locationSchema.safeParse({
    name: formData.get("name"), address: formData.get("address"),
    lat: formData.get("lat"), lng: formData.get("lng"), mapsUrl: formData.get("mapsUrl"),
    charge: Number(formData.get("charge")), isFree: formData.get("isFree") === "true",
    imageUrl: formData.get("imageUrl"),
  });
}

export async function createLocation(_previous: LocationFormState, formData: FormData): Promise<LocationFormState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsed = parseLocation(formData);
  if (!parsed.success) return { error: "Check the location details and image upload, then try again." };
  const input = parsed.data;
  const id = randomUUID();
  try {
    await db.insert(locations).values({
      id, name: input.name, address: input.address, lat: input.lat, lng: input.lng,
      mapsUrl: input.mapsUrl, charge: input.isFree ? 0 : input.charge, isFree: input.isFree,
      imageUrl: input.imageUrl, isActive: true, sortOrder: 0,
    });
    await createTermsRevisionDraft(requestHeaders, [{ section: "general_terms", label: `${input.name} pickup charge (INR)`, previousValue: "New location", newValue: String(input.isFree ? 0 : input.charge) }]);
    await recordAdminAuditEvent(requestHeaders, { action: "location.created", targetType: "location", targetId: id });
  } catch {
    return { error: "The pickup location could not be saved. Please try again." };
  }
  revalidatePublicHomepage();
  redirect("/admin/locations");
}

export async function updateLocation(_previous: LocationFormState, formData: FormData): Promise<LocationFormState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsedId = z.string().uuid().safeParse(formData.get("locationId"));
  if (!parsedId.success) return { error: "This pickup location could not be found." };
  const id = parsedId.data;
  const [existing] = await db.select({ id: locations.id, name: locations.name, charge: locations.charge, isFree: locations.isFree }).from(locations).where(eq(locations.id, id)).limit(1);
  if (!existing) return { error: "This pickup location could not be found." };
  const parsed = parseLocation(formData);
  if (!parsed.success) return { error: "Check the location details and image upload, then try again." };
  const input = parsed.data;
  try {
    await db.update(locations).set({
      name: input.name, address: input.address, lat: input.lat, lng: input.lng,
      mapsUrl: input.mapsUrl, charge: input.isFree ? 0 : input.charge, isFree: input.isFree, imageUrl: input.imageUrl,
    }).where(eq(locations.id, id));
    const previousCharge = existing.isFree ? 0 : existing.charge;
    const updatedCharge = input.isFree ? 0 : input.charge;
    if (previousCharge !== updatedCharge) {
      await createTermsRevisionDraft(requestHeaders, [{ section: "general_terms", label: `${input.name} pickup charge (INR)`, previousValue: String(previousCharge), newValue: String(updatedCharge) }]);
    }
    await recordAdminAuditEvent(requestHeaders, { action: "location.updated", targetType: "location", targetId: id });
  } catch {
    return { error: "The pickup location could not be updated. Please try again." };
  }
  revalidatePublicHomepage();
  redirect("/admin/locations");
}
