import Link from "next/link";
import { inArray } from "drizzle-orm";
import { headers } from "next/headers";
import { HomepageContentForm, type HomepageContentFormData } from "@/components/admin/homepage-content-form";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { siteSettings } from "@/lib/db/app-schema";

const settingKeys = [
  "hero_image_url", "hero_heading", "hero_paragraph", "how_it_works_heading", "how_it_works_paragraph",
  "how_it_works_step_1", "how_it_works_step_2", "how_it_works_step_3", "how_it_works_step_4",
] as const;
const defaults = {
  heroImageUrl: "/images/Kolkata_-City-of-Joy-Collage.webp",
  heroHeading: "Rent a car in Kolkata",
  heroParagraph: "Explore the City of Joy at your own pace with a car that fits your trip.",
  howHeading: "How it works",
  howParagraph: "A straightforward way to get on the road and explore Kolkata.",
  steps: [
    { title: "Choose your car", description: "Pick the car that suits your plans and travel dates." },
    { title: "Verify once", description: "Complete your identity check before your first rental." },
    { title: "Contact on pickup day", description: "We’ll confirm the pickup details with you on the day." },
    { title: "Collect or get it delivered", description: "Pick up your car or arrange delivery at a Kolkata location." },
  ],
} satisfies HomepageContentFormData;

function textValue(settings: Map<string, unknown>, key: string, fallback: string) {
  const value = settings.get(key);
  return typeof value === "string" ? value : fallback;
}

function stepValue(settings: Map<string, unknown>, index: number) {
  const value = settings.get(`how_it_works_step_${index + 1}`);
  if (typeof value !== "object" || value === null || Array.isArray(value)) return defaults.steps[index]!;
  const step = value as Record<string, unknown>;
  return {
    title: typeof step.title === "string" ? step.title : defaults.steps[index]!.title,
    description: typeof step.description === "string" ? step.description : defaults.steps[index]!.description,
  };
}

export default async function AdminHomepageContentPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const rows = await db.select({ key: siteSettings.key, value: siteSettings.valueJson })
    .from(siteSettings).where(inArray(siteSettings.key, [...settingKeys]));
  const settings = new Map(rows.map(({ key, value }) => [key, value]));
  const content: HomepageContentFormData = {
    heroImageUrl: textValue(settings, "hero_image_url", defaults.heroImageUrl),
    heroHeading: textValue(settings, "hero_heading", defaults.heroHeading),
    heroParagraph: textValue(settings, "hero_paragraph", defaults.heroParagraph),
    howHeading: textValue(settings, "how_it_works_heading", defaults.howHeading),
    howParagraph: textValue(settings, "how_it_works_paragraph", defaults.howParagraph),
    steps: [0, 1, 2, 3].map((index) => stepValue(settings, index)),
  };

  return <div className="mx-auto w-full max-w-5xl space-y-6">
    <div className="flex flex-wrap gap-3">
      <Link href="/admin/content/reviews" className="inline-flex min-h-11 items-center font-semibold text-accent">Manage reviews</Link>
      <Link href="/admin/content/contact" className="inline-flex min-h-11 items-center font-semibold text-accent">Edit contact and footer</Link>
      <Link href="/admin/content/handovers" className="inline-flex min-h-11 items-center font-semibold text-accent">Manage handovers</Link>
      <Link href="/admin/content/spots" className="inline-flex min-h-11 items-center font-semibold text-accent">Manage famous spots</Link>
    </div>
    <header>
      <p className="text-sm font-semibold text-accent">Website Content Management</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Homepage hero and How it works</h1>
      <p className="mt-2 text-sm text-text-muted">Change the homepage hero image and copy or update the four booking steps.</p>
    </header>
    <HomepageContentForm content={content} />
  </div>;
}
