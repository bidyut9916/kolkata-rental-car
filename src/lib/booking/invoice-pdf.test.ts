import { describe, expect, it } from "vitest";
import { createBookingInvoicePdf } from "./invoice-pdf";

describe("booking invoice PDF", () => {
  it("creates a downloadable PDF summary without claiming GST invoice status", () => {
    const pdf = createBookingInvoicePdf({
      invoiceNumber: "INV-KCR-2026-ABCDEF12",
      issuedAt: "12 December 2026",
      bookingRef: "KCR-2026-ABCDEF12",
      customerName: "A Customer",
      customerPhone: "9876543210",
      customerEmail: "customer@example.com",
      carName: "Example Car",
      pickupName: "Howrah Station",
      pickupAddress: "Howrah, Kolkata",
      dropName: "Airport",
      dropAddress: "Dum Dum, Kolkata",
      startAt: "12 Dec 2026, 10:00 am",
      endAt: "13 Dec 2026, 10:00 am",
      duration: "1 day, 0 extra hours",
      paymentStatus: "Paid",
      paymentMethod: "Pay at pickup",
      amountReceived: 1500,
      totalAmount: 1500,
      lines: [{ label: "Rental (1 days)", amount: 1500 }],
      addons: [],
    });

    const output = pdf.toString("ascii");
    expect(output.startsWith("%PDF-1.4")).toBe(true);
    expect(output).toContain("Not a GST tax invoice");
    expect(output).toContain("KCR-2026-ABCDEF12");
    expect(output).toMatch(/startxref\n\d+\n%%EOF$/);
  });
});
