import "server-only";
import { eq } from "drizzle-orm";
import { Resend } from "resend";
import { db } from "@/lib/db/client";
import { bookings, cars, customers, locations } from "@/lib/db/schema";
import { env } from "@/lib/env";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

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

export async function sendBookingConfirmationEmails(bookingRef: string) {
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

  if (!booking) return;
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
  const text = `Hello ${booking.customerName},\n\nWe received your booking request.\n\n${details.join("\n")}\n\nThe owner will review your request and contact you about next steps.`;
  const htmlDetails = details.map((line) => `<li>${escapeHtml(line)}</li>`).join("");
  const html = `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#121212"><h1 style="font-size:22px">Booking request received</h1><p>Hello ${escapeHtml(booking.customerName)},</p><p>We received your Kolkata Car Rental booking request.</p><ul>${htmlDetails}</ul><p>The owner will review your request and contact you about next steps.</p></div>`;

  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    await db.update(bookings).set({ customerEmailStatus: "failed" }).where(eq(bookings.bookingRef, bookingRef));
    console.error("Booking confirmation email delivery failed", { bookingRef, recipientType: "customer", reason: "email_not_configured" });
  } else if (booking.customerEmailStatus !== "sent") {
    try {
      const resend = new Resend(env.RESEND_API_KEY);
      const { error } = await resend.emails.send({
        from: env.EMAIL_FROM,
        to: [booking.customerEmail],
        subject: `Booking received: ${booking.bookingRef}`,
        text,
        html,
      });
      if (error) throw new Error("Resend rejected the customer email");
      await db.update(bookings).set({ customerEmailStatus: "sent" }).where(eq(bookings.bookingRef, bookingRef));
    } catch {
      await db.update(bookings).set({ customerEmailStatus: "failed" }).where(eq(bookings.bookingRef, bookingRef)).catch(() => undefined);
      console.error("Booking confirmation email delivery failed", { bookingRef, recipientType: "customer" });
    }
  }

  if (!env.ADMIN_NOTIFY_EMAIL) {
    await db.update(bookings).set({ adminEmailStatus: "failed" }).where(eq(bookings.bookingRef, bookingRef));
    console.error("Booking confirmation email delivery failed", { bookingRef, recipientType: "admin", reason: "admin_email_not_configured" });
  } else if (booking.adminEmailStatus !== "sent" && env.RESEND_API_KEY && env.EMAIL_FROM) {
    try {
      const resend = new Resend(env.RESEND_API_KEY);
      const { error } = await resend.emails.send({
        from: env.EMAIL_FROM,
        to: [env.ADMIN_NOTIFY_EMAIL],
        subject: `New booking request: ${booking.bookingRef}`,
        text: `A new booking request was received.\n\nCustomer: ${booking.customerName}\nCustomer email: ${booking.customerEmail}\n\n${details.join("\n")}`,
        html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#121212"><h1 style="font-size:22px">New booking request</h1><p>Customer: ${escapeHtml(booking.customerName)} (${escapeHtml(booking.customerEmail)})</p><ul>${htmlDetails}</ul></div>`,
      });
      if (error) throw new Error("Resend rejected the admin email");
      await db.update(bookings).set({ adminEmailStatus: "sent" }).where(eq(bookings.bookingRef, bookingRef));
    } catch {
      await db.update(bookings).set({ adminEmailStatus: "failed" }).where(eq(bookings.bookingRef, bookingRef)).catch(() => undefined);
      console.error("Booking confirmation email delivery failed", { bookingRef, recipientType: "admin" });
    }
  } else if (env.ADMIN_NOTIFY_EMAIL && !env.RESEND_API_KEY) {
    await db.update(bookings).set({ adminEmailStatus: "failed" }).where(eq(bookings.bookingRef, bookingRef));
  }
}
