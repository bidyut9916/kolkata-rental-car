"use server";

import { randomUUID } from "node:crypto";
import { and, count, eq, inArray } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { createCarSchema } from "@/lib/cars/car-validation";
import { db } from "@/lib/db/client";
import { bookings, carImages, cars } from "@/lib/db/app-schema";
import { revalidatePublicHomepage } from "@/lib/public/revalidation";
import { createTermsRevisionDraft } from "@/lib/terms/revision-drafts";

export type CarFormState = { error?: string };
export const initialCarFormState: CarFormState = {};

export async function removeCar(formData: FormData): Promise<void> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsedId = z.string().uuid().safeParse(formData.get("carId"));
  if (!parsedId.success) throw new Error("This car could not be found.");
  const id = parsedId.data;
  const [car] = await db.select({ id: cars.id }).from(cars).where(eq(cars.id, id)).limit(1);
  if (!car) throw new Error("This car could not be found.");
  const [bookingCount] = await db.select({ total: count() }).from(bookings).where(eq(bookings.carId, id));

  if ((bookingCount?.total ?? 0) > 0) {
    await db.update(cars).set({ isArchived: true, isActive: false }).where(eq(cars.id, id));
    await recordAdminAuditEvent(requestHeaders, { action: "car.archived", targetType: "car", targetId: id });
  } else {
    let archived = false;
    try {
      await db.delete(cars).where(eq(cars.id, id));
    } catch {
      // A booking may have been created after the count. Preserve the car and disable it.
      await db.update(cars).set({ isArchived: true, isActive: false }).where(eq(cars.id, id));
      archived = true;
    }
    await recordAdminAuditEvent(requestHeaders, { action: archived ? "car.archived" : "car.deleted", targetType: "car", targetId: id });
  }
  revalidatePublicHomepage();
  redirect("/admin/cars");
}

export async function createCar(_previousState: CarFormState, formData: FormData): Promise<CarFormState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);

  const mileage = String(formData.get("mileageKmpl") ?? "").trim();
  const featuresValue = String(formData.get("features") ?? "");
  const additionalImageUrls = formData.getAll("additionalImageUrl").filter((value): value is string => typeof value === "string");
  const parsed = createCarSchema.safeParse({
    name: formData.get("name"), brand: formData.get("brand"), model: formData.get("model"),
    mainImageUrl: formData.get("mainImageUrl"), additionalImageUrls,
    dailyRate: Number(formData.get("dailyRate")), mileageKmpl: mileage ? Number(mileage) : null,
    fuelType: formData.get("fuelType"), transmission: formData.get("transmission"), seats: Number(formData.get("seats")),
    ac: formData.get("ac") === "true", bodyType: formData.get("bodyType"), description: formData.get("description"),
    features: featuresValue.split(/[\n,]/).map((feature) => feature.trim()).filter(Boolean),
    registrationNo: formData.get("registrationNo"), displayOrder: Number(formData.get("displayOrder")),
    isActive: formData.get("isActive") === "true",
  });
  if (!parsed.success) return { error: "Check the car details and ensure the main image has finished uploading." };

  const input = parsed.data;
  const id = randomUUID();
  const slugBase = input.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "car";
  const slug = `${slugBase}-${id.slice(0, 8)}`;
  try {
    await db.insert(cars).values({
      id, slug, name: input.name, brand: input.brand, model: input.model, mainImageUrl: input.mainImageUrl,
      dailyRate: input.dailyRate, mileageKmpl: input.mileageKmpl, fuelType: input.fuelType,
      transmission: input.transmission, seats: input.seats, ac: input.ac, bodyType: input.bodyType,
      description: input.description, featuresJson: input.features, registrationNo: input.registrationNo,
      displayOrder: input.displayOrder, isActive: input.isActive, isArchived: false,
    });
    if (input.additionalImageUrls.length) {
      await db.insert(carImages).values(input.additionalImageUrls.map((url, index) => ({ id: randomUUID(), carId: id, url, sortOrder: index })));
    }
    await createTermsRevisionDraft(requestHeaders, [{ section: "general_terms", label: `${input.name} daily rate (INR per day)`, previousValue: "New car", newValue: String(input.dailyRate) }]);
    await recordAdminAuditEvent(requestHeaders, { action: "car.created", targetType: "car", targetId: id });
  } catch {
    return { error: "The car could not be saved. Please try again." };
  }
  revalidatePublicHomepage();
  redirect("/admin/cars");
}

export async function updateCar(_previousState: CarFormState, formData: FormData): Promise<CarFormState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const idValue = formData.get("carId");
  if (typeof idValue !== "string" || !/^[0-9a-f-]{36}$/i.test(idValue)) return { error: "This car could not be found." };
  const [existingCar] = await db.select({ id: cars.id, name: cars.name, dailyRate: cars.dailyRate, isArchived: cars.isArchived, isActive: cars.isActive }).from(cars).where(eq(cars.id, idValue)).limit(1);
  if (!existingCar) return { error: "This car could not be found." };

  const mileage = String(formData.get("mileageKmpl") ?? "").trim();
  const featuresValue = String(formData.get("features") ?? "");
  const additionalImageUrls = formData.getAll("additionalImageUrl").filter((value): value is string => typeof value === "string");
  const parsed = createCarSchema.safeParse({
    name: formData.get("name"), brand: formData.get("brand"), model: formData.get("model"),
    mainImageUrl: formData.get("mainImageUrl"), additionalImageUrls,
    dailyRate: Number(formData.get("dailyRate")), mileageKmpl: mileage ? Number(mileage) : null,
    fuelType: formData.get("fuelType"), transmission: formData.get("transmission"), seats: Number(formData.get("seats")),
    ac: formData.get("ac") === "true", bodyType: formData.get("bodyType"), description: formData.get("description"),
    features: featuresValue.split(/[\n,]/).map((feature) => feature.trim()).filter(Boolean),
    registrationNo: formData.get("registrationNo"), displayOrder: Number(formData.get("displayOrder")),
    isActive: existingCar.isArchived ? existingCar.isActive : formData.get("isActive") === "true",
  });
  if (!parsed.success) return { error: "Check the car details and ensure image uploads have finished." };

  const input = parsed.data;
  try {
    const currentImages = await db.select({ url: carImages.url, sortOrder: carImages.sortOrder }).from(carImages).where(eq(carImages.carId, idValue));
    const currentUrls = new Set(currentImages.map((image) => image.url));
    const nextUrls = new Set(input.additionalImageUrls);
    const newUrls = input.additionalImageUrls.filter((url) => !currentUrls.has(url));
    const removedUrls = currentImages.filter((image) => !nextUrls.has(image.url)).map((image) => image.url);

    await db.update(cars).set({
      name: input.name, brand: input.brand, model: input.model, mainImageUrl: input.mainImageUrl,
      dailyRate: input.dailyRate, mileageKmpl: input.mileageKmpl, fuelType: input.fuelType,
      transmission: input.transmission, seats: input.seats, ac: input.ac, bodyType: input.bodyType,
      description: input.description, featuresJson: input.features, registrationNo: input.registrationNo,
      displayOrder: input.displayOrder, isActive: existingCar.isArchived ? existingCar.isActive : input.isActive,
    }).where(eq(cars.id, idValue));
    if (newUrls.length) {
      const nextSortOrder = currentImages.reduce((maximum, image) => Math.max(maximum, image.sortOrder), -1) + 1;
      await db.insert(carImages).values(newUrls.map((url, index) => ({ id: randomUUID(), carId: idValue, url, sortOrder: nextSortOrder + index })));
    }
    if (removedUrls.length) {
      await db.delete(carImages).where(and(eq(carImages.carId, idValue), inArray(carImages.url, removedUrls)));
    }
    if (existingCar.dailyRate !== input.dailyRate) {
      await createTermsRevisionDraft(requestHeaders, [{ section: "general_terms", label: `${input.name} daily rate (INR per day)`, previousValue: String(existingCar.dailyRate), newValue: String(input.dailyRate) }]);
    }
    await recordAdminAuditEvent(requestHeaders, { action: "car.updated", targetType: "car", targetId: idValue });
  } catch {
    return { error: "The car could not be updated. Please try again." };
  }
  revalidatePublicHomepage();
  redirect("/admin/cars");
}
