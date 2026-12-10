import { z } from "zod";

const optionalCoordinate = z.preprocess((value) => value === "" || value === null ? null : value, z.coerce.number().finite().nullable());

export const locationSchema = z.object({
  name: z.string().trim().min(2).max(100),
  address: z.string().trim().min(5).max(500),
  lat: optionalCoordinate.refine((value) => value === null || (value >= -90 && value <= 90), "Latitude must be between -90 and 90."),
  lng: optionalCoordinate.refine((value) => value === null || (value >= -180 && value <= 180), "Longitude must be between -180 and 180."),
  mapsUrl: z.preprocess((value) => value === "" ? null : value, z.string().url().max(2000).nullable()),
  charge: z.number().int().min(0).max(10_000_000),
  isFree: z.boolean(),
  imageUrl: z.preprocess((value) => value === "" ? null : value, z.string().url().nullable()).refine((value) => {
    if (value === null) return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && url.hostname.endsWith(".public.blob.vercel-storage.com") &&
        /^\/admin-media\/locations\/[0-9a-f-]{36}\.webp$/i.test(url.pathname) && !url.search && !url.hash;
    } catch { return false; }
  }, "Upload a valid location image first."),
});

export type LocationInput = z.infer<typeof locationSchema>;
