"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { runD1AtomicBatch } from "@/lib/db/client";
import { revalidatePublicHomepage } from "@/lib/public/revalidation";

export type HomepageContentActionState = { error?: string; success?: string };
export const initialHomepageContentActionState: HomepageContentActionState = {};

const safeImageUrl = z.string().trim().min(1).max(2000).refine((value) => {
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return true;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}, "Use a secure image URL.");

const homepageContentSchema = z.object({
  heroImageUrl: safeImageUrl,
  heroHeading: z.string().trim().min(2).max(100),
  heroParagraph: z.string().trim().min(5).max(300),
  howHeading: z.string().trim().min(2).max(100),
  howParagraph: z.string().trim().min(5).max(300),
  step1Title: z.string().trim().min(2).max(80),
  step1Description: z.string().trim().min(5).max(180),
  step2Title: z.string().trim().min(2).max(80),
  step2Description: z.string().trim().min(5).max(180),
  step3Title: z.string().trim().min(2).max(80),
  step3Description: z.string().trim().min(5).max(180),
  step4Title: z.string().trim().min(2).max(80),
  step4Description: z.string().trim().min(5).max(180),
}).strict();

const settingKeyByField = {
  heroImageUrl: "hero_image_url",
  heroHeading: "hero_heading",
  heroParagraph: "hero_paragraph",
  howHeading: "how_it_works_heading",
  howParagraph: "how_it_works_paragraph",
} as const;

export async function saveHomepageContent(_previousState: HomepageContentActionState, formData: FormData): Promise<HomepageContentActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const values = Object.fromEntries(Object.keys(homepageContentSchema.shape).map((key) => [key, formData.get(key)]));
  const parsed = homepageContentSchema.safeParse(values);
  if (!parsed.success) return { error: "Complete the hero and How it works text within the stated limits." };
  const input = parsed.data;

  const settings: Array<{ key: string; value: string | { title: string; description: string } }> = [
    ...Object.entries(settingKeyByField).map(([field, key]) => ({ key, value: input[field as keyof typeof settingKeyByField] })),
    ...([1, 2, 3, 4] as const).map((index) => ({
      key: `how_it_works_step_${index}`,
      value: { title: input[`step${index}Title`], description: input[`step${index}Description`] },
    })),
  ];

  try {
    await runD1AtomicBatch(settings.map(({ key, value }) => ({
      sql: "INSERT INTO site_settings (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json",
      params: [key, JSON.stringify(value)],
    })));
    await recordAdminAuditEvent(requestHeaders, {
      action: "homepage.hero_how_it_works_updated",
      targetType: "site_content",
      targetId: "hero_and_how_it_works",
      details: { settingCount: settings.length },
    });
    revalidatePublicHomepage();
    revalidatePath("/admin/content/homepage");
    return { success: "Homepage hero and How it works content saved." };
  } catch {
    return { error: "Homepage content could not be saved. Please try again." };
  }
}
