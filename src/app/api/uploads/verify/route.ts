import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { BOOKING_UPLOAD_SESSION_COOKIE, CUSTOMER_DOCUMENT_TYPES, verifyBookingUploadSession, verifyCustomerDocumentUpload } from "@/lib/uploads/r2-private";

const requestSchema = z.object({
  documentType: z.enum(CUSTOMER_DOCUMENT_TYPES),
  objectKey: z.string().min(1).max(256),
}).strict();
const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };

export async function POST(request: Request) {
  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403, headers: noStoreHeaders });
  }
  if (request.headers.get("origin") !== requestOrigin) {
    return NextResponse.json({ error: "Cross-origin upload requests are not allowed." }, { status: 403, headers: noStoreHeaders });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400, headers: noStoreHeaders });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide a valid customer document reference." }, { status: 400, headers: noStoreHeaders });
  }

  try {
    const cookieStore = await cookies();
    const session = verifyBookingUploadSession(cookieStore.get(BOOKING_UPLOAD_SESSION_COOKIE)?.value);
    if (!session) return NextResponse.json({ error: "Upload session has expired. Restart document upload." }, { status: 401, headers: noStoreHeaders });
    const verified = await verifyCustomerDocumentUpload({
      sessionId: session.sessionId,
      documentType: parsed.data.documentType,
      objectKey: parsed.data.objectKey,
    });
    return NextResponse.json(verified, { headers: noStoreHeaders });
  } catch (error) {
    if (error instanceof RangeError) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: noStoreHeaders });
    }
    if (error && typeof error === "object" && "$metadata" in error) {
      const metadata = error.$metadata;
      if (metadata && typeof metadata === "object" && "httpStatusCode" in metadata && metadata.httpStatusCode === 404) {
        return NextResponse.json({ error: "Uploaded document was not found. Upload it again." }, { status: 400, headers: noStoreHeaders });
      }
    }
    return NextResponse.json({ error: "Unable to verify the uploaded document right now." }, { status: 503, headers: noStoreHeaders });
  }
}
