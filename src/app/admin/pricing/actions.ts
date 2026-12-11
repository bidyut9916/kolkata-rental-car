"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { pricingSettings } from "@/lib/db/app-schema";
import { createTermsRevisionDraft } from "@/lib/terms/revision-drafts";

export type PricingSettingsFormState = { error?: string; success?: string };
export const initialPricingSettingsFormState: PricingSettingsFormState = {};

const settingsSchema = z.object({
  extraHourRate: z.number().int().safe().min(0).max(10_000_000),
  extraHourCapRule: z.enum(["daily_rate", "uncapped"]),
  minRentalHours: z.number().int().min(1).max(720),
  bufferHours: z.number().int().min(0).max(168),
  additionalDriverFee: z.number().int().safe().min(0).max(10_000_000),
  additionalDriverEnabled: z.boolean(),
  cancellationRules: z.record(z.string().min(1).max(80), z.json()),
});

export async function savePricingSettings(
  _previousState: PricingSettingsFormState,
  formData: FormData,
): Promise<PricingSettingsFormState> {
  const requestHeaders = await headers();
  const session = await requireAdminPageSession(requestHeaders);
  void session;

  let cancellationRules: unknown;
  try {
    cancellationRules = JSON.parse(String(formData.get("cancellationRules") ?? "{}"));
  } catch {
    return { error: "Cancellation rules must be valid JSON." };
  }
  const parsed = settingsSchema.safeParse({
    extraHourRate: Number(formData.get("extraHourRate")),
    extraHourCapRule: formData.get("extraHourCapRule"),
    minRentalHours: Number(formData.get("minRentalHours")),
    bufferHours: Number(formData.get("bufferHours")),
    additionalDriverFee: Number(formData.get("additionalDriverFee")),
    additionalDriverEnabled: formData.get("additionalDriverEnabled") === "true",
    cancellationRules,
  });
  if (!parsed.success) return { error: "Check the rates, rental duration, buffer, and cancellation rules." };

  const values = parsed.data;
  try {
    const [existing] = await db.select().from(pricingSettings).limit(1);
    const changes = [];
    const previousExtraHourRate = existing?.extraHourRate ?? 0;
    const previousCapRule = existing?.extraHourCapRule ?? "daily_rate";
    const previousDriverFee = existing?.additionalDriverFee ?? 0;
    const previousDriverEnabled = existing?.additionalDriverEnabled ?? false;
    const previousCancellationRules = existing?.cancellationRulesJson ?? {};
    if (previousExtraHourRate !== values.extraHourRate) changes.push({ section: "extra_hour_policy" as const, label: "Extra-hour rate (INR)", previousValue: String(previousExtraHourRate), newValue: String(values.extraHourRate) });
    if (previousCapRule !== values.extraHourCapRule) changes.push({ section: "extra_hour_policy" as const, label: "Extra-hour charge cap", previousValue: previousCapRule, newValue: values.extraHourCapRule });
    if (previousDriverFee !== values.additionalDriverFee) changes.push({ section: "addon_conditions" as const, label: "Additional-driver fee (INR)", previousValue: String(previousDriverFee), newValue: String(values.additionalDriverFee) });
    if (previousDriverEnabled !== values.additionalDriverEnabled) changes.push({ section: "addon_conditions" as const, label: "Additional-driver option", previousValue: previousDriverEnabled ? "enabled" : "disabled", newValue: values.additionalDriverEnabled ? "enabled" : "disabled" });
    if (JSON.stringify(previousCancellationRules) !== JSON.stringify(values.cancellationRules)) changes.push({ section: "cancellation_policy" as const, label: "Cancellation rules", previousValue: JSON.stringify(previousCancellationRules), newValue: JSON.stringify(values.cancellationRules) });
    await db.insert(pricingSettings).values({
      id: 1,
      extraHourRate: values.extraHourRate,
      extraHourCapRule: values.extraHourCapRule,
      minRentalHours: values.minRentalHours,
      bufferHours: values.bufferHours,
      cancellationRulesJson: values.cancellationRules,
      additionalDriverFee: values.additionalDriverFee,
      additionalDriverEnabled: values.additionalDriverEnabled,
    }).onConflictDoUpdate({
      target: pricingSettings.id,
      set: {
        extraHourRate: values.extraHourRate,
        extraHourCapRule: values.extraHourCapRule,
        minRentalHours: values.minRentalHours,
        bufferHours: values.bufferHours,
        cancellationRulesJson: values.cancellationRules,
        additionalDriverFee: values.additionalDriverFee,
        additionalDriverEnabled: values.additionalDriverEnabled,
      },
    });
    if (changes.length) await createTermsRevisionDraft(requestHeaders, changes);
    await recordAdminAuditEvent(requestHeaders, {
      action: "pricing_settings.updated",
      targetType: "pricing_settings",
      targetId: "1",
      details: {
        extraHourRate: values.extraHourRate,
        extraHourCapRule: values.extraHourCapRule,
        minRentalHours: values.minRentalHours,
        bufferHours: values.bufferHours,
        additionalDriverFee: values.additionalDriverFee,
        additionalDriverEnabled: values.additionalDriverEnabled,
      },
    });
    return { success: "Pricing settings saved." };
  } catch {
    return { error: "Pricing settings could not be saved. Please try again." };
  }
}
