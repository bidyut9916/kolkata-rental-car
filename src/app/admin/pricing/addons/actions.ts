"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { addons } from "@/lib/db/app-schema";
import { createTermsRevisionDraft } from "@/lib/terms/revision-drafts";

export type AddonFormState = { error?: string; success?: string };
export const initialAddonFormState: AddonFormState = {};

const addonSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().min(2).max(500),
  price: z.coerce.number().int().safe().min(0).max(10_000_000),
  enabled: z.enum(["true", "false"]).transform((value) => value === "true"),
}).strict();

export async function updateAddon(_previousState: AddonFormState, formData: FormData): Promise<AddonFormState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsed = addonSchema.safeParse({
    id: formData.get("addonId"),
    name: formData.get("name"),
    description: formData.get("description"),
    price: formData.get("price"),
    enabled: formData.get("enabled"),
  });
  if (!parsed.success) return { error: "Check the add-on name, description, whole-rupee price, and status." };

  const input = parsed.data;
  const [existing] = await db.select({ id: addons.id, name: addons.name, description: addons.description, price: addons.price, isEnabled: addons.isEnabled }).from(addons).where(eq(addons.id, input.id)).limit(1);
  if (!existing) return { error: "This add-on could not be found." };

  try {
    const changes = [];
    if (existing.name !== input.name) changes.push({ section: "addon_conditions" as const, label: `${input.name} name`, previousValue: existing.name, newValue: input.name });
    if (existing.description !== input.description) changes.push({ section: "addon_conditions" as const, label: `${input.name} description`, previousValue: existing.description, newValue: input.description });
    if (existing.price !== input.price) changes.push({ section: "addon_conditions" as const, label: `${input.name} price (INR)`, previousValue: String(existing.price), newValue: String(input.price) });
    if (existing.isEnabled !== input.enabled) changes.push({ section: "addon_conditions" as const, label: `${input.name} availability`, previousValue: existing.isEnabled ? "enabled" : "disabled", newValue: input.enabled ? "enabled" : "disabled" });
    await db.update(addons).set({
      name: input.name,
      description: input.description,
      price: input.price,
      isEnabled: input.enabled,
    }).where(eq(addons.id, input.id));
    if (changes.length) await createTermsRevisionDraft(requestHeaders, changes);
    await recordAdminAuditEvent(requestHeaders, {
      action: "addon.updated",
      targetType: "addon",
      targetId: input.id,
      details: { name: input.name, price: input.price, enabled: input.enabled },
    });
    revalidatePath("/admin/pricing/addons");
    return { success: "Add-on saved." };
  } catch {
    return { error: "The add-on could not be saved. Please try again." };
  }
}
