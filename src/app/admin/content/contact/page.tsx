import Link from "next/link";
import { inArray } from "drizzle-orm";
import { headers } from "next/headers";
import { ContactContentForm, type ContactContentFormData } from "@/components/admin/contact-content-form";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { siteSettings } from "@/lib/db/app-schema";

const defaults: ContactContentFormData = {
  callNumber: "",
  whatsappNumber: "",
  ctaHeading: "Ready to explore Kolkata on your own time?",
  ctaParagraph: "Choose a car, pick your dates, and explore Kolkata at your own pace.",
  callLabel: "Call CEO",
  whatsappLabel: "WhatsApp CEO",
  bookLabel: "Book a car",
  bookHref: "/book",
  footerDescription: "Self-drive cars for exploring Kolkata on your own time.",
  facebookUrl: "",
  instagramUrl: "",
  youtubeUrl: "",
};

const fields = {
  callNumber: "ceo_call_number",
  whatsappNumber: "ceo_whatsapp_number",
  ctaHeading: "final_cta_heading",
  ctaParagraph: "final_cta_paragraph",
  callLabel: "call_cta_label",
  whatsappLabel: "whatsapp_cta_label",
  bookLabel: "book_cta_label",
  bookHref: "book_cta_href",
  footerDescription: "footer_description",
  facebookUrl: "facebook_url",
  instagramUrl: "instagram_url",
  youtubeUrl: "youtube_url",
} as const;

export default async function AdminContactContentPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const rows = await db.select({ key: siteSettings.key, value: siteSettings.valueJson })
    .from(siteSettings).where(inArray(siteSettings.key, Object.values(fields)));
  const settings = new Map(rows.map(({ key, value }) => [key, value]));
  const content = Object.fromEntries(Object.entries(fields).map(([field, key]) => {
    const value = settings.get(key);
    return [field, typeof value === "string" ? value : defaults[field as keyof ContactContentFormData]];
  })) as ContactContentFormData;

  return <div className="mx-auto w-full max-w-5xl space-y-6">
    <div className="flex flex-wrap gap-3">
      <Link href="/admin/content/homepage" className="inline-flex min-h-11 items-center font-semibold text-accent">Edit hero and How it works</Link>
      <Link href="/admin/content/reviews" className="inline-flex min-h-11 items-center font-semibold text-accent">Manage reviews</Link>
      <Link href="/admin" className="inline-flex min-h-11 items-center font-semibold text-accent">Dashboard</Link>
    </div>
    <header>
      <p className="text-sm font-semibold text-accent">Website Content Management</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Contact, CTA and footer</h1>
      <p className="mt-2 text-sm text-text-muted">Manage the final homepage buttons, contact links, footer description, and social profiles.</p>
    </header>
    <ContactContentForm content={content} />
  </div>;
}
