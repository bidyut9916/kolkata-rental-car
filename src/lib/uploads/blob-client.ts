"use client";

import { upload } from "@vercel/blob/client";
import { MAX_PUBLIC_MEDIA_BYTES, isAllowedMediaSignature, publicMediaCategorySchema, publicMediaTypeSchema } from "@/lib/uploads/blob-policy";

async function compressImage(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This image could not be opened. Choose a valid JPG, PNG or WebP image.");
  }
  try {
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image compression is unavailable in this browser.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.86, 0.75, 0.64, 0.52, 0.4]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob && blob.size <= MAX_PUBLIC_MEDIA_BYTES) {
        return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.webp`, { type: "image/webp", lastModified: file.lastModified });
      }
    }
    throw new Error("This image is still larger than 1.5 MB after compression. Choose a smaller image.");
  } finally {
    bitmap.close();
  }
}

export async function uploadAdminMedia(file: File, category: string): Promise<{ url: string; pathname: string }> {
  const parsedCategory = publicMediaCategorySchema.safeParse(category);
  const parsedType = publicMediaTypeSchema.safeParse(file.type);
  if (!parsedCategory.success) throw new Error("Choose a valid media category.");
  if (!parsedType.success) throw new Error("Upload a JPG, PNG, WebP image or PDF.");

  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!isAllowedMediaSignature(file.type, header)) throw new Error("The file contents do not match the selected file type.");

  const prepared = file.type === "application/pdf" ? file : await compressImage(file);
  if (prepared.size > MAX_PUBLIC_MEDIA_BYTES) throw new Error("Files must be 1.5 MB or smaller.");

  const extension = prepared.type === "application/pdf" ? "pdf" : "webp";
  const blob = await upload(`admin-media/${parsedCategory.data}/${crypto.randomUUID()}.${extension}`, prepared, {
    access: "public",
    handleUploadUrl: "/api/admin/uploads/blob",
    clientPayload: JSON.stringify({ category: parsedCategory.data }),
    multipart: prepared.size > 5 * 1024 * 1024,
  });
  return { url: blob.url, pathname: blob.pathname };
}
