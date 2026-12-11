import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { getHomepageContent } from "@/lib/public/homepage-content";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { activeCars } = await getHomepageContent();
  const baseUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");

  return [
    { url: baseUrl, changeFrequency: "daily", priority: 1 },
    ...activeCars.map((car) => ({
      url: `${baseUrl}/cars/${encodeURIComponent(car.slug)}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
