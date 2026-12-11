"use server";

import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { runD1AtomicBatch, db } from "@/lib/db/client";
import { termsDrafts } from "@/lib/db/app-schema";
import { normalizeTermsSectionContent, termsSectionDefinitions } from "@/lib/terms/sections";

export type PublishTermsState = { error?: string; success?: string };
export const initialPublishTermsState: PublishTermsState = {};

const policyText = z.string().trim().min(5).max(12_000);
const contentSchema = z.object({
  general_terms: policyText,
  cancellation_policy: policyText,
  refund_policy: policyText,
  late_return_policy: policyText,
  extra_hour_policy: policyText,
  fuel_policy: policyText,
  addon_conditions: policyText,
  security_deposit_conditions: policyText,
}).strict();

export async function publishTermsDraft(_previousState: PublishTermsState, formData: FormData): Promise<PublishTermsState> {
  const requestHeaders = await headers();
  const session = await requireAdminPageSession(requestHeaders);
  const parsedId = z.string().uuid().safeParse(formData.get("draftId"));
  if (!parsedId.success) return { error: "Save a valid terms draft before publishing." };

  const [draft, [latestDraft]] = await Promise.all([
    db.select({ id: termsDrafts.id, content: termsDrafts.contentJson }).from(termsDrafts)
      .where(eq(termsDrafts.id, parsedId.data)).limit(1).then((rows) => rows[0]),
    db.select({ id: termsDrafts.id }).from(termsDrafts).orderBy(desc(termsDrafts.createdAt)).limit(1),
  ]);
  if (!draft || draft.id !== latestDraft?.id) return { error: "This is no longer the latest draft. Refresh the terms editor and review the latest draft." };

  const content = normalizeTermsSectionContent(draft.content);
  const validated = contentSchema.safeParse(content);
  if (!validated.success) return { error: "Complete all eight policy sections (5 to 12,000 characters each) and save the draft before publishing." };

  const versionId = randomUUID();
  try {
    await runD1AtomicBatch([
      { sql: "UPDATE terms_versions SET is_current = 0 WHERE is_current = 1", params: [] },
      {
        sql: "INSERT INTO terms_versions (id, version_no, content_json, published_by, published_at, is_current) VALUES (?, COALESCE((SELECT MAX(version_no) + 1 FROM terms_versions), 1), ?, ?, ?, 1)",
        params: [versionId, JSON.stringify({ sections: termsSectionDefinitions.map(({ key, title }) => ({ key, title, content: validated.data[key] })) }), session.user.id, Date.now()],
      },
    ]);
    await recordAdminAuditEvent(requestHeaders, {
      action: "terms.version_published",
      targetType: "terms_version",
      targetId: versionId,
      details: { sourceDraftId: draft.id },
    });
    revalidatePath("/admin/pricing/terms");
    revalidatePath("/terms");
    revalidatePath("/book");
    return { success: "Terms published. New bookings will use this version; existing bookings keep their accepted version." };
  } catch {
    return { error: "The terms version could not be published. No changes were applied; please try again." };
  }
}
