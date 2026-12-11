import { desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { CleanupPreview } from "@/components/admin/cleanup-preview";
import { StorageMetricsSummary } from "@/components/admin/storage-metrics-summary";
import { createCleanupPreview } from "@/app/admin/storage/actions";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { cleanupJobs, storageSnapshots } from "@/lib/db/app-schema";
import { env } from "@/lib/env";
import { CLEANUP_OPTIONS } from "@/lib/storage/cleanup-eligibility";
import { cleanupPreviewSchema } from "@/lib/storage/cleanup-preview-schema";

const services = ["r2", "d1", "blob"] as const;
const cleanupErrorMessages: Record<string, string> = {
  invalid: "Submit a valid cleanup confirmation.",
  preview: "The cleanup preview could not be loaded. Generate a new preview.",
  status: "This cleanup preview is no longer available for execution.",
  confirmation: "The typed confirmation did not match. No data was deleted.",
  expired: "This preview is older than 24 hours or the retention setting changed. Generate a fresh preview.",
  stale: "Eligibility or records changed after this preview. No data was deleted; generate a fresh preview.",
  eligibility: "Current eligibility could not be verified. No deletion was started.",
  audit: "The confirmation could not be recorded. No R2 or D1 deletion was started.",
  r2: "An R2 file could not be deleted and verified. D1 records were left unchanged; retry this preview after checking storage access.",
  stale_after_r2: "R2 files were deleted and verified, but D1 records changed and were left untouched. Generate and review a fresh preview.",
  database: "R2 files were deleted and verified, but the D1 cleanup did not complete. Review the job and retry only after confirming its status.",
};

export default async function AdminStoragePage({ searchParams }: { searchParams: Promise<{ preview?: string | string[]; previewError?: string | string[]; cleanupError?: string | string[]; cleanupExecuted?: string | string[] }> }) {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const params = await searchParams;
  const snapshots = await Promise.all(services.map(async (service) => {
    const [snapshot] = await db.select({
      service: storageSnapshots.service,
      usedBytes: storageSnapshots.usedBytes,
      limitBytes: storageSnapshots.limitBytes,
      objectCount: storageSnapshots.objectCount,
      checkedAt: storageSnapshots.checkedAt,
    }).from(storageSnapshots).where(eq(storageSnapshots.service, service))
      .orderBy(desc(storageSnapshots.checkedAt)).limit(1);
    return snapshot ?? null;
  }));
  const availableSnapshots = snapshots.filter((snapshot) => snapshot !== null);
  const latestUpdate = availableSnapshots.length
    ? Math.max(...availableSnapshots.map((snapshot) => snapshot.checkedAt))
    : null;
  const previewId = typeof params.preview === "string" && z.string().uuid().safeParse(params.preview).success ? params.preview : null;
  const cleanupErrorCode = typeof params.cleanupError === "string" ? params.cleanupError : null;
  const [previewJob] = previewId ? await db.select({ id: cleanupJobs.id, previewJson: cleanupJobs.previewJson })
    .from(cleanupJobs).where(eq(cleanupJobs.id, previewId)).limit(1) : [];
  const previewResult = previewJob ? cleanupPreviewSchema.safeParse(previewJob.previewJson) : null;

  return <div className="mx-auto w-full max-w-6xl space-y-6">
    <header>
      <p className="text-sm font-semibold text-accent">System settings</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Storage Management</h1>
      <p className="mt-2 text-sm text-text-muted">Review usage for customer documents, the database, and website media.</p>
    </header>
    <p className="text-sm text-text-muted">Warning threshold: {env.STORAGE_WARN_PERCENT}%. {latestUpdate == null ? "No metrics have been saved yet; the scheduled collector will populate this page." : `Most recent collection: ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(latestUpdate)}.`}</p>
    <StorageMetricsSummary snapshots={availableSnapshots} warningPercent={env.STORAGE_WARN_PERCENT} />
    {params.cleanupExecuted === "1" && <p role="status" className="rounded-xl border border-border bg-bg p-4 text-sm font-semibold">Cleanup completed. R2 objects were verified removed before the D1 customer records were deleted.</p>}
    {cleanupErrorCode && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-4 text-sm font-medium text-accent">{cleanupErrorMessages[cleanupErrorCode] ?? "Cleanup could not be completed. Check the preview status and try again."}</p>}
    <section aria-labelledby="cleanup-options-title" className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
      <div><h2 id="cleanup-options-title" className="text-lg font-bold">Cleanup options</h2><p className="mt-1 text-sm leading-6 text-text-muted">Options select the oldest eligible customers first. Percent options round down to a whole customer.</p></div>
      {params.previewError && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">The cleanup preview could not be created. Please refresh and try again.</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {CLEANUP_OPTIONS.map((option) => <li key={option.id} className="flex flex-col items-start justify-between gap-3 rounded-xl border border-border bg-bg-alt p-4 sm:flex-row sm:items-center"><div><h3 className="font-semibold">{option.label}</h3><p className="mt-1 text-sm text-text-muted">{option.kind === "fixed" ? `Select up to ${option.amount} records.` : `Select ${option.amount}% of eligible records.`}</p></div><form action={createCleanupPreview}><input type="hidden" name="option" value={option.id} /><button type="submit" className="inline-flex min-h-10 items-center justify-center rounded-xl bg-btn px-4 text-sm font-semibold text-btn-text">Preview cleanup</button></form></li>)}
      </ul>
      <div className="space-y-2 rounded-xl border border-border p-4 text-sm leading-6">
        <p><span className="font-semibold">Retention floor:</span> {env.CUSTOMER_RETENTION_MONTHS} months from the customer’s last activity. Only records older than this floor can be eligible.</p>
        <p><span className="font-semibold">Always excluded:</span> customers with active or upcoming bookings, unpaid or outstanding balances, payment disputes/refunds/chargebacks/review flags, or activity inside the retention floor.</p>
        <p className="text-text-muted">Cleanup requires a separate preview and explicit confirmation. This page does not delete customer data.</p>
      </div>
    </section>
    {previewJob && previewResult?.success && <CleanupPreview jobId={previewJob.id} preview={previewResult.data} />}
    {previewId && !previewResult?.success && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">This cleanup preview is unavailable or invalid. Create a new preview.</p>}
  </div>;
}
