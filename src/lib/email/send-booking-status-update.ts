import "server-only";

import { eq } from "drizzle-orm";
import { Resend } from "resend";
import { db } from "@/lib/db/client";
import { bookings, customers } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { bookingStatusUpdateEmail } from "@/lib/email/templates";

export async function sendBookingStatusUpdate(input: { bookingId: string; status: string; message: string }) {
  try {
    const [booking] = await db.select({
      bookingRef: bookings.bookingRef,
      customerName: customers.name,
      customerEmail: customers.email,
    }).from(bookings).innerJoin(customers, eq(bookings.customerId, customers.id))
      .where(eq(bookings.id, input.bookingId)).limit(1);
    if (!booking || !env.RESEND_API_KEY || !env.EMAIL_FROM) return;
    const email = bookingStatusUpdateEmail({
      customerName: booking.customerName,
      bookingRef: booking.bookingRef,
      status: input.status,
      message: input.message,
    });
    const resend = new Resend(env.RESEND_API_KEY);
    const { error } = await resend.emails.send({ from: env.EMAIL_FROM, to: [booking.customerEmail], ...email });
    if (error) throw new Error("Resend rejected the booking status email.");
  } catch {
    console.error("Booking status email delivery failed", { status: input.status });
  }
}
