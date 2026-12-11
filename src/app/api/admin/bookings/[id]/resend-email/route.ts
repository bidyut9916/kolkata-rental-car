import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { sendBookingConfirmationEmails } from "@/lib/booking/booking-confirmation-email";
import { db } from "@/lib/db/client";
import { bookings } from "@/lib/db/app-schema";

const idSchema = z.string().uuid();
const requestSchema = z.object({ recipient: z.enum(["customer", "admin", "both"]) }).strict();
const noStoreHeaders = { "Cache-Control": "no-store, max-age=0, private" };

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminApiSession(request);
  if (session instanceof Response) return session;
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Booking not found." }, { status: 404, headers: noStoreHeaders });

  let origin: string;
  try { origin = new URL(request.url).origin; } catch {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403, headers: noStoreHeaders });
  }
  if (request.headers.get("origin") !== origin) {
    return NextResponse.json({ error: "Cross-origin email requests are not allowed." }, { status: 403, headers: noStoreHeaders });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400, headers: noStoreHeaders });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Select which booking email to resend." }, { status: 400, headers: noStoreHeaders });

  try {
    const [booking] = await db.select({ bookingRef: bookings.bookingRef }).from(bookings).where(eq(bookings.id, id)).limit(1);
    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404, headers: noStoreHeaders });

    const delivery = await sendBookingConfirmationEmails(booking.bookingRef, {
      recipient: parsed.data.recipient,
      force: true,
    });
    if (!delivery) return NextResponse.json({ error: "Booking not found." }, { status: 404, headers: noStoreHeaders });

    try {
      await recordAdminAuditEvent(request.headers, {
        action: "booking.email_resent",
        targetType: "booking",
        targetId: id,
        details: {
          bookingRef: booking.bookingRef,
          recipient: parsed.data.recipient,
          customerResult: parsed.data.recipient === "admin" ? "not_requested" : delivery.customerEmailStatus,
          adminResult: parsed.data.recipient === "customer" ? "not_requested" : delivery.adminEmailStatus,
        },
      });
    } catch {
      console.error("Booking email resend audit event failed", { bookingRef: booking.bookingRef });
    }

    const failed = (parsed.data.recipient !== "admin" && delivery.customerEmailStatus !== "sent") ||
      (parsed.data.recipient !== "customer" && delivery.adminEmailStatus !== "sent");
    return NextResponse.json({
      customerEmailStatus: delivery.customerEmailStatus,
      adminEmailStatus: delivery.adminEmailStatus,
      sent: !failed,
    }, { status: failed ? 503 : 200, headers: noStoreHeaders });
  } catch {
    return NextResponse.json({ error: "Unable to resend the booking email right now." }, { status: 503, headers: noStoreHeaders });
  }
}
