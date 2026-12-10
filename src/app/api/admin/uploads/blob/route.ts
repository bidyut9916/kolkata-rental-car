import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { requireAdminApiSession } from "@/lib/auth/admin-guard";
import { MAX_PUBLIC_MEDIA_BYTES, blobTokenPayloadSchema, publicMediaTypeSchema } from "@/lib/uploads/blob-policy";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const admin = await requireAdminApiSession(request);
  if (admin instanceof Response) return admin;

  try {
    const body = await request.json() as HandleUploadBody;
    const result = await handleUpload({
      request,
      body,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const parsedPayload = blobTokenPayloadSchema.safeParse(clientPayload ? JSON.parse(clientPayload) : null);
        const match = /^admin-media\/(cars|locations|reviews|handovers|spots|hero)\/[0-9a-f-]{36}\.(webp|pdf)$/i.exec(pathname);
        if (!parsedPayload.success || !match || parsedPayload.data.category !== match[1]) {
          throw new Error("Invalid media upload request.");
        }
        const contentType = match[2] === "pdf" ? "application/pdf" : "image/webp";
        if (!publicMediaTypeSchema.safeParse(contentType).success) throw new Error("Invalid media type.");
        return { allowedContentTypes: [contentType], maximumSizeInBytes: MAX_PUBLIC_MEDIA_BYTES, addRandomSuffix: false, allowOverwrite: false };
      },
    });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Unable to authorize this media upload." }, { status: 400 });
  }
}
