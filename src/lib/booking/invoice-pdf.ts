type InvoiceLine = { label: string; amount: number };

export type BookingInvoiceData = {
  invoiceNumber: string;
  issuedAt: string;
  bookingRef: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  carName: string;
  pickupName: string;
  pickupAddress: string;
  dropName: string;
  dropAddress: string;
  startAt: string;
  endAt: string;
  duration: string;
  paymentStatus: string;
  paymentMethod: string;
  amountReceived: number;
  totalAmount: number;
  lines: InvoiceLine[];
  addons: InvoiceLine[];
};

function ascii(value: string) {
  return value.normalize("NFKD").replace(/[^\x20-\x7E]/g, "?");
}

function pdfEscape(value: string) {
  return ascii(value).replace(/([\\()])/g, "\\$1");
}

function money(amount: number) {
  return `INR ${amount.toLocaleString("en-IN")}`;
}

/** Creates a compact one-page booking invoice summary using built-in PDF Helvetica. */
export function createBookingInvoicePdf(invoice: BookingInvoiceData) {
  const lines = [
    "KOLKATA CAR RENTAL",
    "BOOKING INVOICE SUMMARY",
    "Not a GST tax invoice. Business GST details are not configured.",
    "",
    `Invoice: ${invoice.invoiceNumber}`,
    `Issued: ${invoice.issuedAt}`,
    `Booking reference: ${invoice.bookingRef}`,
    "",
    "CUSTOMER",
    invoice.customerName,
    `Phone: ${invoice.customerPhone}`,
    `Email: ${invoice.customerEmail}`,
    "",
    "BOOKING",
    `Car: ${invoice.carName}`,
    `Pick-up: ${invoice.startAt}`,
    `${invoice.pickupName}, ${invoice.pickupAddress}`,
    `Return: ${invoice.endAt}`,
    `${invoice.dropName}, ${invoice.dropAddress}`,
    `Duration: ${invoice.duration}`,
    "",
    "PRICE BREAKDOWN",
    ...invoice.lines.map((line) => `${line.label}: ${money(line.amount)}`),
    ...invoice.addons.map((line) => `${line.label}: ${money(line.amount)}`),
    `Total: ${money(invoice.totalAmount)}`,
    `Amount received: ${money(invoice.amountReceived)}`,
    `Balance: ${money(Math.max(0, invoice.totalAmount - invoice.amountReceived))}`,
    `Payment method: ${invoice.paymentMethod}`,
    `Payment status: ${invoice.paymentStatus}`,
    "",
    "This document summarizes the booking and recorded payments.",
  ];

  const content = ["BT", "/F1 10 Tf", "50 790 Td", "14 TL"];
  lines.forEach((line, index) => {
    if (index > 0) content.push("T*");
    if (index === 0) content.push("/F1 16 Tf");
    else if ([1, 8, 13, 21].includes(index)) content.push("/F1 12 Tf");
    else if (index === 2) content.push("/F1 9 Tf");
    content.push(`(${pdfEscape(line)}) Tj`);
  });
  content.push("ET");
  const stream = content.join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`,
  ];
  let document = "%PDF-1.4\n%KCR\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(document, "ascii"));
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(document, "ascii");
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    document += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(document, "ascii");
}
