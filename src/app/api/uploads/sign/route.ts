import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createBookingUploadSession,
  createCustomerDocumentUpload,
  BOOKING_UPLOAD_SESSION_COOKIE,
  CUSTOMER_DOCUMENT_TYPES,
  MAX_CUSTOMER_DOCUMENT_BYTES,
  verifyBookingUploadSession,
  type CustomerDocumentContentType,
} from "@/lib/uploads/r2-private";

const requestSchema = z.object({
  documentType: z.enum(CUSTOMER_DOCUMENT_TYPES),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  size: z.number().int().positive().max(MAX_CUSTOMER_DOCUMENT_BYTES),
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
    return NextResponse.json(
      { error: "Provide a supported document type, content type, and file size up to 5 MB." },
      { status: 400, headers: noStoreHeaders },
    );
  }

  try {
    const cookieStore = await cookies();
    const existingSession = verifyBookingUploadSession(cookieStore.get(BOOKING_UPLOAD_SESSION_COOKIE)?.value);
    const newSession = existingSession ? null : createBookingUploadSession();
    const session = existingSession ?? newSession!;
    const upload = await createCustomerDocumentUpload({
      sessionId: session.sessionId,
      documentType: parsed.data.documentType,
      contentType: parsed.data.contentType as CustomerDocumentContentType,
      size: parsed.data.size,
    });
    const response = NextResponse.json(upload, { headers: noStoreHeaders });

    if (newSession) {
      response.cookies.set(BOOKING_UPLOAD_SESSION_COOKIE, newSession.cookieValue, {
        httpOnly: true,
        secure: new URL(requestOrigin).protocol === "https:",
        sameSite: "strict",
        path: "/api",
        maxAge: Math.max(0, session.expiresAt - Math.floor(Date.now() / 1000)),
      });
    }
    return response;
  } catch (error) {
    if (error instanceof RangeError) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: noStoreHeaders });
    }
    return NextResponse.json({ error: "Private document upload is not available right now." }, { status: 503, headers: noStoreHeaders });
  }
}
