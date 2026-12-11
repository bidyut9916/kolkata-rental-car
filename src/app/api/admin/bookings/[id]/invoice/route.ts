import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { bookingAddons, bookings, cars, customers, locations, payments } from "@/lib/db/app-schema";
import { createBookingInvoicePdf } from "@/lib/booking/invoice-pdf";
import { alias } from "drizzle-orm/sqlite-core";

const idSchema = z.string().uuid();
const noStoreHeaders = { "Cache-Control": "no-store, max-age=0, private" };

function formatDateTime(timestamp: number | null) {
  if (timestamp == null) return "Not recorded";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

function formatIssuedAt(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

function statusLabel(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminApiSession(_request);
  if (session instanceof Response) return session;

  const { id } = await params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Booking not found." }, { status: 404, headers: noStoreHeaders });

  try {
    const dropLocation = alias(locations, "invoice_drop_location");
    const [booking] = await db.select({
      id: bookings.id,
      bookingRef: bookings.bookingRef,
      startAt: bookings.startAt,
      endAt: bookings.endAt,
      fullDays: bookings.fullDays,
      extraHours: bookings.extraHours,
      baseAmount: bookings.baseAmount,
      extraHourAmount: bookings.extraHourAmount,
      pickupFee: bookings.pickupFee,
      dropFee: bookings.dropFee,
      addonsAmount: bookings.addonsAmount,
      discountAmount: bookings.discountAmount,
      totalAmount: bookings.totalAmount,
      amountReceived: bookings.amountReceived,
      paymentStatus: bookings.paymentStatus,
      paymentMethod: bookings.paymentMethod,
      customerName: customers.name,
      customerPhone: customers.phone,
      customerEmail: customers.email,
      carName: cars.name,
      pickupName: locations.name,
      pickupAddress: locations.address,
      dropName: dropLocation.name,
      dropAddress: dropLocation.address,
    }).from(bookings)
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .innerJoin(cars, eq(bookings.carId, cars.id))
      .innerJoin(locations, eq(bookings.pickupLocationId, locations.id))
      .innerJoin(dropLocation, eq(bookings.dropLocationId, dropLocation.id))
      .where(eq(bookings.id, id)).limit(1);
    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404, headers: noStoreHeaders });

    const [addons, paymentsReceived] = await Promise.all([
      db.select({ name: bookingAddons.nameSnapshot, price: bookingAddons.priceSnapshot })
        .from(bookingAddons).where(eq(bookingAddons.bookingId, id)),
      db.select({ amount: payments.amount }).from(payments)
        .where(and(eq(payments.bookingId, id), eq(payments.status, "paid"))),
    ]);
    const paidByTransactions = paymentsReceived.reduce((total, payment) => total + payment.amount, 0);
    const amountReceived = Math.max(booking.amountReceived, paidByTransactions);
    const issuedAt = Date.now();
    await recordAdminAuditEvent(_request.headers, {
      action: "booking.invoice_downloaded",
      targetType: "booking",
      targetId: booking.id,
      details: { bookingRef: booking.bookingRef, invoiceNumber: `INV-${booking.bookingRef}` },
    });

    const pdf = createBookingInvoicePdf({
      invoiceNumber: `INV-${booking.bookingRef}`,
      issuedAt: formatIssuedAt(issuedAt),
      bookingRef: booking.bookingRef,
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      customerEmail: booking.customerEmail,
      carName: booking.carName,
      pickupName: booking.pickupName,
      pickupAddress: booking.pickupAddress,
      dropName: booking.dropName,
      dropAddress: booking.dropAddress,
      startAt: formatDateTime(booking.startAt),
      endAt: formatDateTime(booking.endAt),
      duration: `${booking.fullDays} days, ${booking.extraHours} extra hours`,
      paymentStatus: statusLabel(booking.paymentStatus),
      paymentMethod: booking.paymentMethod === "online" ? "Online" : "Pay at pickup",
      amountReceived,
      totalAmount: booking.totalAmount,
      lines: [
        { label: `Rental (${booking.fullDays} days)`, amount: booking.baseAmount },
        ...(booking.extraHourAmount > 0 ? [{ label: `Extra hours (${booking.extraHours})`, amount: booking.extraHourAmount }] : []),
        { label: "Pick-up charge", amount: booking.pickupFee },
        { label: "Return charge", amount: booking.dropFee },
        ...(booking.discountAmount > 0 ? [{ label: "Discount", amount: -booking.discountAmount }] : []),
      ],
      addons: addons.map((addon) => ({ label: addon.name, amount: addon.price })),
    });

    return new Response(pdf, {
      status: 200,
      headers: {
        ...noStoreHeaders,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="invoice-${booking.bookingRef}.pdf"`,
        "Content-Length": String(pdf.byteLength),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Unable to generate this invoice right now." }, { status: 503, headers: noStoreHeaders });
  }
}
