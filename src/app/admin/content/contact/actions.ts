"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { runD1AtomicBatch } from "@/lib/db/client";
import { revalidatePublicHomepage } from "@/lib/public/revalidation";

export type ContactContentActionState = { error?: string; success?: string };
export const initialContactContentActionState: ContactContentActionState = {};

function validPhone(value: string) {
  if (!value) return true;
  if (!/^\+?[\d\s().-]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, "");
  return digits.length === 10 || (digits.length === 11 && digits.startsWith("0"))
    || (digits.length === 12 && digits.startsWith("91"))
    || (digits.length >= 8 && digits.length <= 15 && value.startsWith("+"));
}

const optionalHttpsUrl = z.preprocess((value) => value == null ? "" : typeof value === "string" ? value.trim() : value,
  z.union([z.literal(""), z.string().url().startsWith("https://")]));
const contentSchema = z.object({
  callNumber: z.string().trim().max(40).refine(validPhone, "Enter a valid phone number."),
  whatsappNumber: z.string().trim().max(40).refine(validPhone, "Enter a valid phone number."),
  ctaHeading: z.string().trim().min(2).max(100),
  ctaParagraph: z.string().trim().min(5).max(300),
  callLabel: z.string().trim().min(2).max(50),
  whatsappLabel: z.string().trim().min(2).max(50),
  bookLabel: z.string().trim().min(2).max(50),
  bookHref: z.string().trim().min(1).max(300).refine((value) => /^\/(?!\/)[A-Za-z0-9/_#?=&%-]*$/.test(value), "Use an internal page link such as /book or /#cars."),
  footerDescription: z.string().trim().min(5).max(300),
  facebookUrl: optionalHttpsUrl,
  instagramUrl: optionalHttpsUrl,
  youtubeUrl: optionalHttpsUrl,
}).strict();

export async function saveContactContent(_previousState: ContactContentActionState, formData: FormData): Promise<ContactContentActionState> {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const parsed = contentSchema.safeParse({
    callNumber: formData.get("callNumber"),
    whatsappNumber: formData.get("whatsappNumber"),
    ctaHeading: formData.get("ctaHeading"),
    ctaParagraph: formData.get("ctaParagraph"),
    callLabel: formData.get("callLabel"),
    whatsappLabel: formData.get("whatsappLabel"),
    bookLabel: formData.get("bookLabel"),
    bookHref: formData.get("bookHref"),
    footerDescription: formData.get("footerDescription"),
    facebookUrl: formData.get("facebookUrl"),
    instagramUrl: formData.get("instagramUrl"),
    youtubeUrl: formData.get("youtubeUrl"),
  });
  if (!parsed.success) return { error: "Check the phone numbers, CTA text, internal booking link, footer text, and HTTPS social links." };
  const input = parsed.data;
  const settings = [
    ["ceo_call_number", input.callNumber],
    ["ceo_whatsapp_number", input.whatsappNumber],
    ["final_cta_heading", input.ctaHeading],
    ["final_cta_paragraph", input.ctaParagraph],
    ["call_cta_label", input.callLabel],
    ["whatsapp_cta_label", input.whatsappLabel],
    ["book_cta_label", input.bookLabel],
    ["book_cta_href", input.bookHref],
    ["footer_description", input.footerDescription],
    ["facebook_url", input.facebookUrl],
    ["instagram_url", input.instagramUrl],
    ["youtube_url", input.youtubeUrl],
  ] as const;
  try {
    await runD1AtomicBatch(settings.map(([key, value]) => ({
      sql: "INSERT INTO site_settings (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json",
      params: [key, JSON.stringify(value)],
    })));
    await recordAdminAuditEvent(requestHeaders, {
      action: "homepage.contact_cta_footer_updated",
      targetType: "site_content",
      targetId: "contact_cta_footer",
      details: { settingCount: settings.length },
    });
    revalidatePublicHomepage();
    revalidatePath("/admin/content/contact");
    return { success: "Contact details, CTA, and footer content saved." };
  } catch {
    return { error: "Contact details and footer content could not be saved. Please try again." };
  }
}
