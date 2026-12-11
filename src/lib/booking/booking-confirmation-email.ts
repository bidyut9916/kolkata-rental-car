import "server-only";
import { eq } from "drizzle-orm";
import { Resend } from "resend";
import { db } from "@/lib/db/client";
import { bookings, cars, customers, locations } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { getAdminNotificationEmail } from "@/lib/email/notification-settings";
import { adminBookingNotificationEmail, customerBookingConfirmationEmail } from "@/lib/email/templates";

function formatDateTime(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

function money(amount: number) {
  return `INR ${amount.toLocaleString("en-IN")}`;
}

export async function sendBookingConfirmationEmails(
  bookingRef: string,
  options: { recipient?: "customer" | "admin" | "both"; force?: boolean } = {},
) {
  const recipient = options.recipient ?? "both";
  const force = options.force ?? false;
  const resendApiKey = env.RESEND_API_KEY;
  const emailFrom = env.EMAIL_FROM;
  const [booking] = await db.select({
    bookingRef: bookings.bookingRef,
    startAt: bookings.startAt,
    endAt: bookings.endAt,
    priceSnapshot: bookings.priceSnapshotJson,
    paymentMethod: bookings.paymentMethod,
    status: bookings.status,
    termsVersionId: bookings.termsVersionId,
    customerEmailStatus: bookings.customerEmailStatus,
    adminEmailStatus: bookings.adminEmailStatus,
    customerName: customers.name,
    customerEmail: customers.email,
    carName: cars.name,
    pickupName: locations.name,
    pickupAddress: locations.address,
  }).from(bookings)
    .innerJoin(customers, eq(bookings.customerId, customers.id))
    .innerJoin(cars, eq(bookings.carId, cars.id))
    .innerJoin(locations, eq(bookings.pickupLocationId, locations.id))
    .where(eq(bookings.bookingRef, bookingRef)).limit(1);

  if (!booking) return null;
  const price = booking.priceSnapshot as { totalAmount?: unknown } | null;
  const totalAmount = typeof price?.totalAmount === "number" && Number.isSafeInteger(price.totalAmount)
    ? price.totalAmount
    : null;
  const details = [
    `Booking reference: ${booking.bookingRef}`,
    `Car: ${booking.carName}`,
    `Pick-up: ${formatDateTime(booking.startAt)} at ${booking.pickupName}, ${booking.pickupAddress}`,
    `Return: ${formatDateTime(booking.endAt)}`,
    `Total: ${totalAmount === null ? "See booking summary" : money(totalAmount)}`,
    `Payment: ${booking.paymentMethod === "online" ? "Pay online" : "Pay at pickup"}`,
    `Booking status: ${booking.status.replaceAll("_", " ")}`,
    `Terms version accepted: ${booking.termsVersionId}`,
  ];
  const customerTemplate = customerBookingConfirmationEmail({ customerName: booking.customerName, bookingRef: booking.bookingRef, details });
  const adminTemplate = adminBookingNotificationEmail({ customerName: booking.customerName, customerEmail: booking.customerEmail, bookingRef: booking.bookingRef, details });

  const shouldSendCustomer = (recipient === "customer" || recipient === "both") && (force || booking.customerEmailStatus !== "sent");
  const shouldSendAdmin = (recipient === "admin" || recipient === "both") && (force || booking.adminEmailStatus !== "sent");
  let adminEmail: string | null = null;
  if (shouldSendAdmin) {
    try { adminEmail = await getAdminNotificationEmail(); } catch { adminEmail = null; }
  }
  let customerEmailStatus = booking.customerEmailStatus;
  let adminEmailStatus = booking.adminEmailStatus;

  if (shouldSendCustomer && (!resendApiKey || !emailFrom)) {
    await db.update(bookings).set({ customerEmailStatus: "failed" }).where(eq(bookings.bookingRef, bookingRef));
    customerEmailStatus = "failed";
    console.error("Booking confirmation email delivery failed", { bookingRef, recipientType: "customer", reason: "email_not_configured" });
  } else if (shouldSendCustomer && resendApiKey && emailFrom) {
    try {
      const resend = new Resend(resendApiKey);
      const { error } = await resend.emails.send({
        from: emailFrom,
        to: [booking.customerEmail],
        subject: customerTemplate.subject,
        text: customerTemplate.text,
        html: customerTemplate.html,
      });
      if (error) throw new Error("Resend rejected the customer email");
      await db.update(bookings).set({ customerEmailStatus: "sent" }).where(eq(bookings.bookingRef, bookingRef));
      customerEmailStatus = "sent";
    } catch {
      await db.update(bookings).set({ customerEmailStatus: "failed" }).where(eq(bookings.bookingRef, bookingRef)).catch(() => undefined);
      customerEmailStatus = "failed";
      console.error("Booking confirmation email delivery failed", { bookingRef, recipientType: "customer" });
    }
  }

  if (shouldSendAdmin && !adminEmail) {
    await db.update(bookings).set({ adminEmailStatus: "failed" }).where(eq(bookings.bookingRef, bookingRef));
    adminEmailStatus = "failed";
    console.error("Booking confirmation email delivery failed", { bookingRef, recipientType: "admin", reason: "admin_email_not_configured" });
  } else if (shouldSendAdmin && adminEmail && resendApiKey && emailFrom) {
    try {
      const resend = new Resend(resendApiKey);
      const { error } = await resend.emails.send({
        from: emailFrom,
        to: [adminEmail],
        subject: adminTemplate.subject,
        text: adminTemplate.text,
        html: adminTemplate.html,
      });
      if (error) throw new Error("Resend rejected the admin email");
      await db.update(bookings).set({ adminEmailStatus: "sent" }).where(eq(bookings.bookingRef, bookingRef));
      adminEmailStatus = "sent";
    } catch {
      await db.update(bookings).set({ adminEmailStatus: "failed" }).where(eq(bookings.bookingRef, bookingRef)).catch(() => undefined);
      adminEmailStatus = "failed";
      console.error("Booking confirmation email delivery failed", { bookingRef, recipientType: "admin" });
    }
  } else if (shouldSendAdmin && adminEmail && (!resendApiKey || !emailFrom)) {
    await db.update(bookings).set({ adminEmailStatus: "failed" }).where(eq(bookings.bookingRef, bookingRef));
    adminEmailStatus = "failed";
  }

  return { customerEmailStatus, adminEmailStatus };
}
