"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { termsDrafts } from "@/lib/db/app-schema";
import { termsSectionDefinitions } from "@/lib/terms/sections";

export type TermsDraftFormState = { error?: string; success?: string };
export const initialTermsDraftFormState: TermsDraftFormState = {};

const termsContentSchema = z.object({
  general_terms: z.string().trim().min(5).max(12_000),
  cancellation_policy: z.string().trim().min(5).max(12_000),
  refund_policy: z.string().trim().min(5).max(12_000),
  late_return_policy: z.string().trim().min(5).max(12_000),
  extra_hour_policy: z.string().trim().min(5).max(12_000),
  fuel_policy: z.string().trim().min(5).max(12_000),
  addon_conditions: z.string().trim().min(5).max(12_000),
  security_deposit_conditions: z.string().trim().min(5).max(12_000),
}).strict();

export async function saveTermsDraft(_previousState: TermsDraftFormState, formData: FormData): Promise<TermsDraftFormState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);

  const values = Object.fromEntries(termsSectionDefinitions.map(({ key }) => [key, formData.get(key)]));
  const parsed = termsContentSchema.safeParse(values);
  if (!parsed.success) return { error: "Complete all eight policy sections. Each section must contain 5 to 12,000 characters." };

  const content = {
    sections: termsSectionDefinitions.map(({ key, title }) => ({ key, title, content: parsed.data[key] })),
  };
  const id = randomUUID();
  try {
    await db.insert(termsDrafts).values({
      id,
      contentJson: content,
      generatedFromChangesJson: null,
    });
    await recordAdminAuditEvent(requestHeaders, {
      action: "terms.draft_saved",
      targetType: "terms_draft",
      targetId: id,
      details: { sectionCount: termsSectionDefinitions.length },
    });
    revalidatePath("/admin/pricing/terms");
    return { success: "Terms draft saved. It is not published and does not affect current bookings." };
  } catch {
    return { error: "The terms draft could not be saved. Please try again." };
  }
}
