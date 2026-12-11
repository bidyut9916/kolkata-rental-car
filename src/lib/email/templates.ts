export type EmailTemplate = { subject: string; text: string; html: string };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

function layout(title: string, content: string) {
  return `<div style="max-width:600px;margin:0 auto;padding:24px;font-family:Arial,sans-serif;line-height:1.6;color:#121212"><h1 style="font-size:22px">${escapeHtml(title)}</h1>${content}<p style="margin-top:28px;color:#666;font-size:13px">Kolkata Car Rental</p></div>`;
}

export function verificationCodeEmail(input: { code: string; purpose: "booking" | "notification"; expiresMinutes?: number }): EmailTemplate {
  const expires = input.expiresMinutes ?? 10;
  const title = input.purpose === "booking" ? "Verify your email" : "Verify notification email address";
  const instruction = input.purpose === "booking" ? "Enter this code to continue your booking:" : "Enter this code in Email Management to activate this notification address:";
  const text = `${instruction}\n\n${input.code}\n\nThis code expires in ${expires} minutes. If you did not request it, you can ignore this email.`;
  return {
    subject: input.purpose === "booking" ? "Your Kolkata Car Rental verification code" : "Verify notification email address",
    text,
    html: layout(title, `<p>${instruction}</p><p style="font-size:30px;font-weight:700;letter-spacing:8px">${escapeHtml(input.code)}</p><p>This code expires in ${expires} minutes. If you did not request it, you can ignore this email.</p>`),
  };
}

export function customerBookingConfirmationEmail(input: { customerName: string; bookingRef: string; details: string[] }): EmailTemplate {
  const text = `Hello ${input.customerName},\n\nWe received your booking request.\n\n${input.details.join("\n")}\n\nThe owner will review your request and contact you about next steps.`;
  const list = input.details.map((detail) => `<li>${escapeHtml(detail)}</li>`).join("");
  return {
    subject: `Booking received: ${input.bookingRef}`,
    text,
    html: layout("Booking request received", `<p>Hello ${escapeHtml(input.customerName)},</p><p>We received your Kolkata Car Rental booking request.</p><ul>${list}</ul><p>The owner will review your request and contact you about next steps.</p>`),
  };
}

export function adminBookingNotificationEmail(input: { customerName: string; customerEmail: string; bookingRef: string; details: string[] }): EmailTemplate {
  const text = `A new booking request was received.\n\nCustomer: ${input.customerName}\nCustomer email: ${input.customerEmail}\n\n${input.details.join("\n")}`;
  const list = input.details.map((detail) => `<li>${escapeHtml(detail)}</li>`).join("");
  return {
    subject: `New booking request: ${input.bookingRef}`,
    text,
    html: layout("New booking request", `<p>Customer: ${escapeHtml(input.customerName)} (${escapeHtml(input.customerEmail)})</p><ul>${list}</ul>`),
  };
}

export function bookingStatusUpdateEmail(input: { customerName: string; bookingRef: string; status: string; message: string }): EmailTemplate {
  const text = `Hello ${input.customerName},\n\nYour booking ${input.bookingRef} is ${input.status}.\n\n${input.message}`;
  return {
    subject: `Booking ${input.status}: ${input.bookingRef}`,
    text,
    html: layout(`Booking ${input.status}`, `<p>Hello ${escapeHtml(input.customerName)},</p><p>Your booking <strong>${escapeHtml(input.bookingRef)}</strong> is ${escapeHtml(input.status)}.</p><p>${escapeHtml(input.message)}</p>`),
  };
}

export function storageWarningEmail(input: { service: string; usedPercent: number; used: string; limit: string }): EmailTemplate {
  const text = `${input.service} storage is at ${input.usedPercent}% (${input.used} of ${input.limit}). Review storage management in the admin dashboard.`;
  return {
    subject: `Storage warning: ${input.service} at ${input.usedPercent}%`,
    text,
    html: layout("Storage usage warning", `<p>${escapeHtml(input.service)} storage is at <strong>${input.usedPercent}%</strong>.</p><p>${escapeHtml(input.used)} of ${escapeHtml(input.limit)} used.</p><p>Review storage management in the admin dashboard.</p>`),
  };
}

export function securityAlertEmail(input: { title: string; message: string; occurredAt: string }): EmailTemplate {
  const text = `${input.title}\n\n${input.message}\n\nTime: ${input.occurredAt}\nIf you do not recognize this activity, contact the site owner.`;
  return {
    subject: `Security alert: ${input.title}`,
    text,
    html: layout("Security alert", `<p><strong>${escapeHtml(input.title)}</strong></p><p>${escapeHtml(input.message)}</p><p>Time: ${escapeHtml(input.occurredAt)}</p><p>If you do not recognize this activity, contact the site owner.</p>`),
  };
}
