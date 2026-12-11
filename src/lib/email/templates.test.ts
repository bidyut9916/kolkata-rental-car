import { describe, expect, it } from "vitest";
import {
  adminBookingNotificationEmail,
  bookingStatusUpdateEmail,
  customerBookingConfirmationEmail,
  securityAlertEmail,
  storageWarningEmail,
  verificationCodeEmail,
} from "./templates";

describe("email templates", () => {
  it("builds booking and notification verification emails without exposing unsafe HTML", () => {
    const booking = verificationCodeEmail({ code: "123456", purpose: "booking" });
    const notification = verificationCodeEmail({ code: "654321", purpose: "notification" });
    expect(booking.subject).toContain("verification code");
    expect(notification.text).toContain("10 minutes");
    expect(notification.html).toContain("654321");
  });

  it("escapes customer and booking values in customer and admin booking templates", () => {
    const customer = customerBookingConfirmationEmail({ customerName: "<script>", bookingRef: "BK&1", details: ["Car: <img>"] });
    const admin = adminBookingNotificationEmail({ customerName: "<script>", customerEmail: "a&b@example.com", bookingRef: "BK&1", details: ["Car: <img>"] });
    expect(customer.html).not.toContain("<script>");
    expect(customer.html).toContain("&lt;script&gt;");
    expect(admin.html).toContain("a&amp;b@example.com");
    expect(admin.subject).toContain("BK&1");
  });

  it("renders status, storage, and security notification content", () => {
    expect(bookingStatusUpdateEmail({ customerName: "Sam", bookingRef: "BK1", status: "rescheduled", message: "Dates changed." }).text).toContain("Dates changed.");
    expect(storageWarningEmail({ service: "R2", usedPercent: 80, used: "8 GB", limit: "10 GB" }).subject).toContain("80%");
    expect(securityAlertEmail({ title: "New login", message: "Review your account.", occurredAt: "Today" }).html).toContain("Review your account.");
  });
});
