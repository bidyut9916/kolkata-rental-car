import { z } from "zod";

export const carImageUrlSchema = z.string().refine((value) => {
  if (process.env.NODE_ENV !== "production" && /^\/seed-assets\/cars\/[a-z0-9-]+\.svg$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.endsWith(".public.blob.vercel-storage.com") &&
      /^\/admin-media\/cars\/[0-9a-f-]{36}\.webp$/i.test(url.pathname) && !url.search && !url.hash;
  } catch {
    return false;
  }
}, "Upload a valid car image first.");

export const createCarSchema = z.object({
  name: z.string().trim().min(2).max(80),
  brand: z.string().trim().min(1).max(50),
  model: z.string().trim().min(1).max(50),
  mainImageUrl: carImageUrlSchema,
  additionalImageUrls: z.array(carImageUrlSchema).max(10).refine((urls) => new Set(urls).size === urls.length, "Each additional image must be unique."),
  dailyRate: z.number().int().min(1).max(10_000_000),
  mileageKmpl: z.number().positive().max(200).nullable(),
  fuelType: z.enum(["Petrol", "Diesel", "CNG", "Electric"]),
  transmission: z.enum(["Automatic", "Manual"]),
  seats: z.number().int().min(1).max(12),
  ac: z.boolean(),
  bodyType: z.string().trim().min(1).max(40),
  description: z.string().trim().min(1).max(2000),
  features: z.array(z.string().trim().min(1).max(50)).max(20),
  registrationNo: z.string().trim().max(20),
  displayOrder: z.number().int().min(0).max(100_000),
  isActive: z.boolean(),
});

export type CreateCarInput = z.infer<typeof createCarSchema>;
