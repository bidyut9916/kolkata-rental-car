import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, ne, notExists } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { db } from "@/lib/db/client";
import { storageSnapshots } from "@/lib/db/schema";
import { authorizeCronRequest } from "@/lib/cron/authorization";
import { getAdminNotificationEmail } from "@/lib/email/notification-settings";
import { storageWarningEmail } from "@/lib/email/templates";
import { env } from "@/lib/env";
import { collectStorageMetrics } from "@/lib/storage/storage-metrics";
import type { StorageMetric } from "@/lib/storage/storage-metric-core";

const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };
const warningWindowMs = 24 * 60 * 60 * 1000;

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes;
  let unitIndex = -1;
  do { value /= 1024; unitIndex += 1; } while (value >= 1024 && unitIndex < units.length - 1);
  return `${value.toLocaleString("en-IN", { maximumFractionDigits: 1 })} ${units[unitIndex]}`;
}

async function sendStorageWarning(recipient: string, metric: StorageMetric) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  const percent = metric.usedBytes / metric.limitBytes * 100;
  const email = storageWarningEmail({
    service: metric.service.toUpperCase(),
    usedPercent: Number(percent.toFixed(1)),
    used: formatBytes(metric.usedBytes),
    limit: formatBytes(metric.limitBytes),
  });
  try {
    const resend = new Resend(env.RESEND_API_KEY);
    const { error } = await resend.emails.send({ from: env.EMAIL_FROM, to: [recipient], ...email });
    return !error;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const authorization = authorizeCronRequest(request);
  if (authorization === "not_configured") {
    return NextResponse.json({ error: "Cron authentication is not configured." }, { status: 503, headers: noStoreHeaders });
  }
  if (authorization !== "authorized") {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: noStoreHeaders });
  }

  const now = new Date().getTime();
  try {
    const metrics = await collectStorageMetrics(now);
    const snapshotIds = new Map(metrics.map((metric) => [metric.service, randomUUID()]));
    await db.insert(storageSnapshots).values(metrics.map((metric) => ({
      id: snapshotIds.get(metric.service)!,
      service: metric.service,
      usedBytes: metric.usedBytes,
      limitBytes: metric.limitBytes,
      objectCount: metric.objectCount,
      checkedAt: now,
      warnedAt: null,
    })));

    const thresholdBytes = metrics.map((metric) => ({ metric, thresholdReached: metric.usedBytes / metric.limitBytes * 100 >= env.STORAGE_WARN_PERCENT }))
      .filter(({ thresholdReached }) => thresholdReached);
    const recentWarningRows = await Promise.all(thresholdBytes.map(async ({ metric }) => {
      const [recent] = await db.select({ warnedAt: storageSnapshots.warnedAt })
        .from(storageSnapshots).where(and(
          eq(storageSnapshots.service, metric.service),
          gt(storageSnapshots.warnedAt, now - warningWindowMs),
        )).orderBy(desc(storageSnapshots.warnedAt)).limit(1);
      return { service: metric.service, recentlyWarned: recent != null };
    }));
    const recentWarnings = new Set(recentWarningRows.filter((row) => row.recentlyWarned).map((row) => row.service));
    const recipient = thresholdBytes.length ? await getAdminNotificationEmail().catch(() => null) : null;
    let warningsSent = 0;
    let warningsPending = recipient ? 0 : thresholdBytes.filter(({ metric }) => !recentWarnings.has(metric.service)).length;
    for (const { metric } of thresholdBytes) {
      if (recentWarnings.has(metric.service)) continue;
      if (!recipient) continue;
      const snapshotId = snapshotIds.get(metric.service)!;
      const [claim] = await db.update(storageSnapshots).set({ warnedAt: now }).where(and(
        eq(storageSnapshots.id, snapshotId),
        notExists(db.select({ id: storageSnapshots.id }).from(storageSnapshots).where(and(
          eq(storageSnapshots.service, metric.service),
          gt(storageSnapshots.warnedAt, now - warningWindowMs),
          ne(storageSnapshots.id, snapshotId),
        ))),
      )).returning({ id: storageSnapshots.id });
      if (!claim) continue;
      const sent = await sendStorageWarning(recipient, metric);
      if (!sent) {
        await db.update(storageSnapshots).set({ warnedAt: null }).where(and(
          eq(storageSnapshots.id, snapshotId), eq(storageSnapshots.warnedAt, now),
        ));
        warningsPending += 1;
        console.error("Storage warning email delivery failed", { service: metric.service });
        continue;
      }
      warningsSent += 1;
    }

    revalidatePath("/admin/storage");
    revalidatePath("/admin");
    return NextResponse.json({ snapshots: metrics.length, warningsSent, warningsPending }, { headers: noStoreHeaders });
  } catch {
    console.error("Storage metrics collection failed");
    return NextResponse.json({ error: "Storage metrics could not be collected." }, { status: 503, headers: noStoreHeaders });
  }
}
