import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { EmailSettingsForms } from "@/components/admin/email-settings-forms";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { notificationSettings } from "@/lib/db/schema";
import { env } from "@/lib/env";

export default async function AdminEmailPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const [settings] = await db.select({
    adminEmail: notificationSettings.adminEmail,
    pendingEmail: notificationSettings.pendingEmail,
    verifiedAt: notificationSettings.verifiedAt,
  }).from(notificationSettings).where(eq(notificationSettings.id, 1)).limit(1);
  const currentEmail = settings?.adminEmail.trim() || env.ADMIN_NOTIFY_EMAIL?.trim() || null;

  return <div className="mx-auto w-full max-w-4xl space-y-6">
    <header>
      <p className="text-sm font-semibold text-accent">System settings</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Email Management</h1>
      <p className="mt-2 text-sm text-text-muted">Manage where booking and system notifications are delivered.</p>
    </header>
    {settings?.verifiedAt && <p className="text-sm text-text-muted">Notification address verified {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(settings.verifiedAt)}.</p>}
    <EmailSettingsForms currentEmail={currentEmail} pendingEmail={settings?.pendingEmail ?? null} />
  </div>;
}
