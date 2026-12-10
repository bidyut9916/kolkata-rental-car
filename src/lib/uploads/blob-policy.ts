import { z } from "zod";

export const MAX_PUBLIC_MEDIA_BYTES = 1_572_864;
export const publicMediaCategorySchema = z.enum(["cars", "locations", "reviews", "handovers", "spots", "hero"]);
export const publicMediaTypeSchema = z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
export const blobTokenPayloadSchema = z.object({ category: publicMediaCategorySchema }).strict();

export function isAllowedMediaSignature(type: string, bytes: Uint8Array): boolean {
  switch (type) {
    case "image/jpeg": return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png": return bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte);
    case "image/webp": return bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
    case "application/pdf": return bytes.length >= 5 && String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-";
    default: return false;
  }
}
