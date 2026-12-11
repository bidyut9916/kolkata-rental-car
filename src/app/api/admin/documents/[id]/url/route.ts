import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { bookingDocuments, bookings } from "@/lib/db/app-schema";
import { createCustomerDocumentViewUrl } from "@/lib/uploads/r2-private";
import { CUSTOMER_DOCUMENT_CONTENT_TYPES } from "@/lib/uploads/customer-document-policy";

const idSchema = z.string().uuid();
const contentTypeSchema = z.enum(CUSTOMER_DOCUMENT_CONTENT_TYPES);
const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminApiSession(request);
  if (session instanceof Response) return session;

  const { id } = await params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Document not found." }, { status: 404, headers: noStoreHeaders });
  }

  try {
    const [document] = await db.select({
      id: bookingDocuments.id,
      type: bookingDocuments.type,
      objectKey: bookingDocuments.r2Key,
      contentType: bookingDocuments.mime,
      deletedAt: bookingDocuments.deletedAt,
      bookingRef: bookings.bookingRef,
    }).from(bookingDocuments)
      .innerJoin(bookings, eq(bookingDocuments.bookingId, bookings.id))
      .where(eq(bookingDocuments.id, id)).limit(1);

    const contentType = contentTypeSchema.safeParse(document?.contentType);
    if (!document || document.deletedAt != null || !contentType.success) {
      return NextResponse.json({ error: "Document not found." }, { status: 404, headers: noStoreHeaders });
    }

    const signedView = await createCustomerDocumentViewUrl({
      objectKey: document.objectKey,
      contentType: contentType.data,
    });
    await recordAdminAuditEvent(request.headers, {
      action: "booking_document_view_url_issued",
      targetType: "booking_document",
      targetId: document.id,
      details: {
        bookingRef: document.bookingRef,
        type: document.type,
        expiresInSeconds: signedView.expiresIn,
      },
    });

    return NextResponse.json(signedView, { headers: noStoreHeaders });
  } catch {
    return NextResponse.json({ error: "Unable to open this document right now." }, { status: 503, headers: noStoreHeaders });
  }
}
