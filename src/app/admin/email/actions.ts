"use server";

import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { Resend } from "resend";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit-storage";
import { db } from "@/lib/db/client";
import { notificationSettings } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { getAdminNotificationEmail } from "@/lib/email/notification-settings";
import { verificationCodeEmail } from "@/lib/email/templates";

export type EmailSettingsActionState = { error?: string; success?: string };
export const initialEmailSettingsActionState: EmailSettingsActionState = {};

const emailSchema = z.string().trim().toLowerCase().email().max(254);
const codeSchema = z.string().regex(/^\d{6}$/);
const CODE_LIFETIME_MS = 10 * 60 * 1000;

function codeHash(email: string, code: string, issuedAt: number) {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("Admin email verification is not configured.");
  return createHmac("sha256", secret).update(`notification-email:v1:${email}:${issuedAt}:${code}`).digest("hex");
}

async function verifiedAdmin() {
  const requestHeaders = await headers();
  const session = await requireAdminPageSession(requestHeaders);
  return { requestHeaders, session };
}

export async function sendNotificationEmailVerification(_previous: EmailSettingsActionState, formData: FormData): Promise<EmailSettingsActionState> {
  const { requestHeaders, session } = await verifiedAdmin();
  const parsed = z.object({ email: emailSchema }).strict().safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: "Enter a valid email address." };
  const email = parsed.data.email;

  const [sendLimit, adminLimit] = await Promise.all([
    consumeAuthRateLimit(`notification-email:send:${email}`, { window: 15 * 60, max: 3 }),
    consumeAuthRateLimit(`notification-email:admin:${session.user.id}`, { window: 60 * 60, max: 5 }),
  ]);
  if (!sendLimit.allowed || !adminLimit.allowed) return { error: "Too many verification emails. Please wait before trying again." };
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return { error: "Email delivery is not configured. Set the Resend API key and sender address." };

  const now = new Date().getTime();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const storedHash = `${now}.${codeHash(email, code, now)}`;
  const [current] = await db.select({ adminEmail: notificationSettings.adminEmail, verifiedAt: notificationSettings.verifiedAt })
    .from(notificationSettings).where(eq(notificationSettings.id, 1)).limit(1);
  try {
    await db.insert(notificationSettings).values({
      id: 1,
      adminEmail: current?.adminEmail ?? env.ADMIN_NOTIFY_EMAIL ?? "",
      pendingEmail: email,
      pendingCodeHash: storedHash,
      verifiedAt: current?.verifiedAt ?? null,
    }).onConflictDoUpdate({
      target: notificationSettings.id,
      set: { pendingEmail: email, pendingCodeHash: storedHash },
    });
    const resend = new Resend(env.RESEND_API_KEY);
    const emailContent = verificationCodeEmail({ code, purpose: "notification" });
    const { error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: [email],
      subject: emailContent.subject,
      text: emailContent.text,
      html: emailContent.html,
    });
    if (error) throw new Error("Email provider rejected the verification email.");
  } catch {
    await db.update(notificationSettings).set({ pendingEmail: null, pendingCodeHash: null })
      .where(eq(notificationSettings.pendingCodeHash, storedHash)).catch(() => undefined);
    return { error: "The verification email could not be sent. Check the sender configuration and try again." };
  }
  await recordAdminAuditEvent(requestHeaders, { action: "notification_email.verification_sent", targetType: "notification_settings", targetId: "1" });
  revalidatePath("/admin/email");
  return { success: `A verification code was sent to ${email}. It expires in 10 minutes.` };
}

export async function verifyNotificationEmail(_previous: EmailSettingsActionState, formData: FormData): Promise<EmailSettingsActionState> {
  const { requestHeaders, session } = await verifiedAdmin();
  const parsed = z.object({ code: codeSchema }).strict().safeParse({ code: formData.get("code") });
  if (!parsed.success) return { error: "Enter the six-digit verification code." };
  const limit = await consumeAuthRateLimit(`notification-email:verify:${session.user.id}`, { window: 15 * 60, max: 5 });
  if (!limit.allowed) return { error: "Too many incorrect attempts. Request a new verification code later." };

  const [settings] = await db.select().from(notificationSettings).where(eq(notificationSettings.id, 1)).limit(1);
  if (!settings?.pendingEmail || !settings.pendingCodeHash) return { error: "Request a new verification code first." };
  const separator = settings.pendingCodeHash.indexOf(".");
  const issuedAt = Number(settings.pendingCodeHash.slice(0, separator));
  const expectedHex = settings.pendingCodeHash.slice(separator + 1);
  const suppliedHex = codeHash(settings.pendingEmail, parsed.data.code, issuedAt);
  const expected = Buffer.from(expectedHex, "hex");
  const supplied = Buffer.from(suppliedHex, "hex");
  if (!Number.isSafeInteger(issuedAt) || separator <= 0 || Date.now() - issuedAt > CODE_LIFETIME_MS || Date.now() < issuedAt || expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return { error: "That code is invalid or expired. Request a new verification code." };
  }

  const email = settings.pendingEmail;
  const updated = await db.update(notificationSettings).set({
    adminEmail: email,
    pendingEmail: null,
    pendingCodeHash: null,
    verifiedAt: new Date().getTime(),
  }).where(eq(notificationSettings.pendingCodeHash, settings.pendingCodeHash)).returning({ id: notificationSettings.id });
  if (!updated.length) return { error: "The pending email changed. Request a new verification code." };
  await recordAdminAuditEvent(requestHeaders, { action: "notification_email.verified", targetType: "notification_settings", targetId: "1" });
  revalidatePath("/admin/email");
  revalidatePath("/admin");
  return { success: "The notification email address is now active." };
}

export async function sendNotificationTestEmail(_previous: EmailSettingsActionState, _formData: FormData): Promise<EmailSettingsActionState> {
  void _previous;
  void _formData;
  const { requestHeaders, session } = await verifiedAdmin();
  const limit = await consumeAuthRateLimit(`notification-email:test:${session.user.id}`, { window: 60 * 60, max: 3 });
  if (!limit.allowed) return { error: "The test email limit was reached. Try again later." };
  const recipient = await getAdminNotificationEmail();
  if (!recipient) return { error: "Set and verify a notification email address first." };
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return { error: "Email delivery is not configured. Set the Resend API key and sender address." };
  try {
    const resend = new Resend(env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: [recipient],
      subject: "Test notification email",
      text: "Your notification email is configured correctly. This is a test message from your car rental website.",
    });
    if (error) throw new Error("Email provider rejected the test email.");
  } catch {
    return { error: "The test email could not be sent. Check the Resend configuration and try again." };
  }
  await recordAdminAuditEvent(requestHeaders, { action: "notification_email.test_sent", targetType: "notification_settings", targetId: "1" });
  return { success: `Test email sent to ${recipient}.` };
}
