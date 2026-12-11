import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { notificationSettings } from "@/lib/db/schema";
import { env } from "@/lib/env";

export async function getAdminNotificationEmail(): Promise<string | null> {
  const [settings] = await db.select({ email: notificationSettings.adminEmail })
    .from(notificationSettings).where(eq(notificationSettings.id, 1)).limit(1);
  const email = settings?.email ?? env.ADMIN_NOTIFY_EMAIL ?? null;
  return email?.trim().toLowerCase() || null;
}
