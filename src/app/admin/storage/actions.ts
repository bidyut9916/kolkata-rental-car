"use server";

import { randomUUID } from "node:crypto";
import { getIP } from "better-auth/api";
import { and, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db, runD1AtomicBatch } from "@/lib/db/client";
import { bookingActivity, bookingAddons, bookingDocuments, bookingTech, bookings, cleanupJobs, customers, payments, storageSnapshots } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { CLEANUP_OPTIONS, cleanupRetentionCutoff, evaluateCleanupEligibility, selectCleanupCustomers } from "@/lib/storage/cleanup-eligibility";
import { cleanupPreviewSchema } from "@/lib/storage/cleanup-preview-schema";
import { deleteCustomerDocumentObject } from "@/lib/uploads/r2-private";

const optionSchema = z.enum(CLEANUP_OPTIONS.map(({ id }) => id) as [typeof CLEANUP_OPTIONS[number]["id"], ...typeof CLEANUP_OPTIONS[number]["id"][]]);

function estimateRowsBytes(databaseBytes: number | null, databaseRows: number, rowsToRemove: number) {
  if (databaseBytes == null || databaseRows <= 0 || rowsToRemove <= 0) return databaseBytes === 0 ? 0 : null;
  const estimate = Math.ceil(databaseBytes * rowsToRemove / databaseRows);
  return Number.isSafeInteger(estimate) ? estimate : null;
}

export async function createCleanupPreview(formData: FormData): Promise<never> {
  const requestHeaders = await headers();
  const session = await requireAdminPageSession(requestHeaders);
  const parsedOption = optionSchema.safeParse(formData.get("option"));
  if (!parsedOption.success) redirect("/admin/storage?previewError=1");

  let previewId: string;
  try {
    const [customerRows, bookingRows, paymentRows, documentRows, techRows, addonRows, activityRows, [d1Snapshot]] = await Promise.all([
      db.select({ id: customers.id, name: customers.name, createdAt: customers.createdAt }).from(customers),
      db.select({
        id: bookings.id, customerId: bookings.customerId, bookingRef: bookings.bookingRef, status: bookings.status,
        paymentStatus: bookings.paymentStatus, amountReceived: bookings.amountReceived, totalAmount: bookings.totalAmount,
        startAt: bookings.startAt, endAt: bookings.endAt, createdAt: bookings.createdAt, updatedAt: bookings.updatedAt,
      }).from(bookings),
      db.select({ bookingId: payments.bookingId, status: payments.status }).from(payments),
      db.select({ id: bookingDocuments.id, bookingId: bookingDocuments.bookingId, type: bookingDocuments.type,
        r2Key: bookingDocuments.r2Key, sizeBytes: bookingDocuments.sizeBytes, createdAt: bookingDocuments.createdAt,
        deletedAt: bookingDocuments.deletedAt }).from(bookingDocuments),
      db.select({ bookingId: bookingTech.bookingId }).from(bookingTech),
      db.select({ bookingId: bookingAddons.bookingId }).from(bookingAddons),
      db.select({ bookingId: bookingActivity.bookingId }).from(bookingActivity),
      db.select({ usedBytes: storageSnapshots.usedBytes, objectCount: storageSnapshots.objectCount })
        .from(storageSnapshots).where(eq(storageSnapshots.service, "d1")).orderBy(desc(storageSnapshots.checkedAt)).limit(1),
    ]);
    const now = new Date().getTime();
    const decisions = evaluateCleanupEligibility({
      customers: customerRows,
      bookings: bookingRows,
      payments: paymentRows,
      now,
      retentionMonths: env.CUSTOMER_RETENTION_MONTHS,
    });
    const selection = selectCleanupCustomers(decisions, parsedOption.data);
    const selectedIdSet = new Set(selection.selected.map(({ customerId }) => customerId));
    const selectedBookings = bookingRows.filter((booking) => selectedIdSet.has(booking.customerId));
    const bookingOwner = new Map(selectedBookings.map(({ id, customerId }) => [id, customerId]));
    const filesByCustomer = new Map<string, typeof documentRows>();
    for (const document of documentRows) {
      const ownerId = bookingOwner.get(document.bookingId);
      if (!ownerId || document.deletedAt != null) continue;
      filesByCustomer.set(ownerId, [...(filesByCustomer.get(ownerId) ?? []), document]);
    }
    const bookingsByCustomer = new Map<string, typeof selectedBookings>();
    for (const booking of selectedBookings) bookingsByCustomer.set(booking.customerId, [...(bookingsByCustomer.get(booking.customerId) ?? []), booking]);

    const rowsByCustomer = new Map<string, number>();
    for (const customerId of selectedIdSet) {
      const ids = selectedBookings.filter((booking) => booking.customerId === customerId).map(({ id }) => id);
      const bookingSet = new Set(ids);
      const rowCount = 1 + ids.length +
        paymentRows.filter((row) => bookingSet.has(row.bookingId)).length +
        documentRows.filter((row) => bookingSet.has(row.bookingId)).length +
        techRows.filter((row) => bookingSet.has(row.bookingId)).length +
        addonRows.filter((row) => bookingSet.has(row.bookingId)).length +
        activityRows.filter((row) => bookingSet.has(row.bookingId)).length;
      rowsByCustomer.set(customerId, rowCount);
    }
    const d1RowsToRemove = [...rowsByCustomer.values()].reduce((sum, count) => sum + count, 0);
    const d1SnapshotBytes = d1Snapshot?.usedBytes ?? null;
    const d1RowTotal = d1Snapshot?.objectCount ?? 0;
    const selectedCustomers = selection.selected.map((decision) => {
      const customerBookings = (bookingsByCustomer.get(decision.customerId) ?? []).sort((first, second) => second.startAt - first.startAt);
      const files = filesByCustomer.get(decision.customerId) ?? [];
      const estimatedD1Rows = rowsByCustomer.get(decision.customerId) ?? 1;
      return {
        id: decision.customerId,
        name: decision.name,
        lastActivityAt: decision.lastActivityAt,
        bookingCount: decision.bookingCount,
        estimatedD1Rows,
        estimatedD1Bytes: estimateRowsBytes(d1SnapshotBytes, d1RowTotal, estimatedD1Rows),
        bookings: customerBookings.map((booking) => ({
          bookingRef: booking.bookingRef, status: booking.status, startAt: booking.startAt, endAt: booking.endAt,
          paymentStatus: booking.paymentStatus, totalAmount: booking.totalAmount, amountReceived: booking.amountReceived,
        })),
        files: files.map((file) => ({
          bookingRef: customerBookings.find(({ id }) => id === file.bookingId)?.bookingRef ?? "Unknown booking",
          type: file.type, sizeBytes: file.sizeBytes, createdAt: file.createdAt,
        })),
      };
    });
    const excludedCustomers = selection.excluded.map((decision) => ({
      id: decision.customerId,
      name: decision.name,
      lastActivityAt: decision.lastActivityAt,
      bookingCount: decision.bookingCount,
      reasons: decision.exclusionReasons,
    }));
    const r2Files = selection.selected.flatMap(({ customerId }) => (filesByCustomer.get(customerId) ?? [])
      .map((file) => ({ key: file.r2Key, sizeBytes: file.sizeBytes })));
    const estimatedR2Bytes = r2Files.reduce((sum, file) => sum + file.sizeBytes, 0);
    const estimatedD1Bytes = estimateRowsBytes(d1SnapshotBytes, d1RowTotal, d1RowsToRemove);
    const estimatedTotalBytes = estimatedD1Bytes == null ? null : estimatedD1Bytes + estimatedR2Bytes;
    const rawPreview = {
      version: 1 as const,
      optionId: parsedOption.data,
      generatedAt: now,
      retentionMonths: env.CUSTOMER_RETENTION_MONTHS,
      eligibleCount: selection.eligibleCount,
      selectedCustomerCount: selection.selectedCount,
      excludedCustomerCount: excludedCustomers.length,
      selectedCustomers,
      excludedCustomers,
      estimatedR2Bytes,
      estimatedD1Bytes,
      estimatedTotalBytes,
      d1RowsToRemove,
      filesToRemove: r2Files.length,
      publicBlobFilesAffected: 0 as const,
      manifest: {
        customerIds: selection.selected.map(({ customerId }) => customerId),
        bookingIds: selectedBookings.map(({ id }) => id),
        r2Files,
      },
    };
    const preview = cleanupPreviewSchema.parse(rawPreview);
    previewId = randomUUID();
    await db.insert(cleanupJobs).values({
      id: previewId,
      option: parsedOption.data,
      previewJson: preview,
      status: "previewed",
      createdBy: session.user.id,
    });
    await recordAdminAuditEvent(requestHeaders, {
      action: "storage.cleanup_preview_created",
      targetType: "cleanup_job",
      targetId: previewId,
      details: { option: parsedOption.data, selectedCount: selection.selectedCount, excludedCount: excludedCustomers.length },
    });
  } catch {
    redirect("/admin/storage?previewError=1");
  }
  revalidatePath("/admin/storage");
  redirect(`/admin/storage?preview=${previewId}`);
}

const executeCleanupSchema = z.object({
  jobId: z.string().uuid(),
  confirmation: z.string().trim().min(1).max(100),
}).strict();

function cleanupError(jobId: string, reason: string): never {
  redirect(`/admin/storage?preview=${encodeURIComponent(jobId)}&cleanupError=${encodeURIComponent(reason)}`);
}

export async function executeCleanupPreview(formData: FormData): Promise<never> {
  const requestHeaders = await headers();
  const session = await requireAdminPageSession(requestHeaders);
  const parsed = executeCleanupSchema.safeParse({ jobId: formData.get("jobId"), confirmation: formData.get("confirmation") });
  if (!parsed.success) redirect("/admin/storage?cleanupError=invalid");

  const [job] = await db.select({ id: cleanupJobs.id, option: cleanupJobs.option, status: cleanupJobs.status, previewJson: cleanupJobs.previewJson })
    .from(cleanupJobs).where(eq(cleanupJobs.id, parsed.data.jobId)).limit(1);
  const previewResult = job ? cleanupPreviewSchema.safeParse(job.previewJson) : null;
  if (!job || !previewResult?.success) cleanupError(parsed.data.jobId, "preview");
  const preview = previewResult.data;
  if (job.option !== preview.optionId || job.status === "executed" || job.status === "cancelled") cleanupError(job.id, "status");
  if (preview.selectedCustomerCount === 0 || parsed.data.confirmation !== `DELETE ${preview.selectedCustomerCount} CUSTOMERS`) cleanupError(job.id, "confirmation");

  const now = new Date().getTime();
  if (now < preview.generatedAt || now - preview.generatedAt > 24 * 60 * 60 * 1000 || preview.retentionMonths !== env.CUSTOMER_RETENTION_MONTHS) {
    cleanupError(job.id, "expired");
  }

  let current: { customerIdsJson: string; bookingIdsJson: string; r2KeysJson: string };
  let previewIsStale = false;
  try {
    const [customerRows, bookingRows, paymentRows, documentRows] = await Promise.all([
      db.select({ id: customers.id, name: customers.name, createdAt: customers.createdAt }).from(customers),
      db.select({
        id: bookings.id, customerId: bookings.customerId, status: bookings.status,
        paymentStatus: bookings.paymentStatus, amountReceived: bookings.amountReceived, totalAmount: bookings.totalAmount,
        startAt: bookings.startAt, endAt: bookings.endAt, createdAt: bookings.createdAt, updatedAt: bookings.updatedAt,
      }).from(bookings),
      db.select({ bookingId: payments.bookingId, status: payments.status }).from(payments),
      db.select({ bookingId: bookingDocuments.bookingId, r2Key: bookingDocuments.r2Key, deletedAt: bookingDocuments.deletedAt }).from(bookingDocuments),
    ]);
    const currentDecisions = evaluateCleanupEligibility({
      customers: customerRows,
      bookings: bookingRows,
      payments: paymentRows,
      now,
      retentionMonths: env.CUSTOMER_RETENTION_MONTHS,
    });
    const selectedIds = new Set(preview.manifest.customerIds);
    const currentDecisionMap = new Map(currentDecisions.map((decision) => [decision.customerId, decision]));
    if (preview.manifest.customerIds.length !== preview.selectedCustomerCount || preview.manifest.customerIds.some((id) => currentDecisionMap.get(id)?.exclusionReasons.length !== 0)) previewIsStale = true;
    const currentBookingIds = bookingRows.filter((booking) => selectedIds.has(booking.customerId)).map(({ id }) => id).sort();
    const expectedBookingIds = [...preview.manifest.bookingIds].sort();
    if (JSON.stringify(currentBookingIds) !== JSON.stringify(expectedBookingIds)) previewIsStale = true;
    const bookingIds = new Set(expectedBookingIds);
    const currentR2Keys = documentRows.filter((document) => bookingIds.has(document.bookingId) && document.deletedAt == null)
      .map(({ r2Key }) => r2Key).sort();
    const expectedR2Keys = preview.manifest.r2Files.map(({ key }) => key).sort();
    if (JSON.stringify(currentR2Keys) !== JSON.stringify(expectedR2Keys)) previewIsStale = true;
    current = { customerIdsJson: JSON.stringify(preview.manifest.customerIds), bookingIdsJson: JSON.stringify(expectedBookingIds), r2KeysJson: JSON.stringify(expectedR2Keys) };
  } catch {
    cleanupError(job.id, "eligibility");
  }
  if (previewIsStale) cleanupError(job.id, "stale");

  if (job.status === "previewed") {
    const [claimed] = await db.update(cleanupJobs).set({ status: "confirmed" })
      .where(and(eq(cleanupJobs.id, job.id), eq(cleanupJobs.status, "previewed")))
      .returning({ id: cleanupJobs.id });
    if (!claimed) {
      const [latest] = await db.select({ status: cleanupJobs.status }).from(cleanupJobs).where(eq(cleanupJobs.id, job.id)).limit(1);
      if (latest?.status !== "confirmed") cleanupError(job.id, "status");
    }
  }

  try {
    await recordAdminAuditEvent(requestHeaders, {
      action: "storage.cleanup_confirmation_started",
      targetType: "cleanup_job",
      targetId: job.id,
      details: { option: preview.optionId, customerCount: preview.selectedCustomerCount, fileCount: preview.filesToRemove },
    });
  } catch {
    cleanupError(job.id, "audit");
  }

  for (const file of preview.manifest.r2Files) {
    try {
      await deleteCustomerDocumentObject(file.key);
    } catch {
      console.error("Customer storage cleanup stopped before database deletion", { cleanupJobId: job.id });
      cleanupError(job.id, "r2");
    }
  }

  const executionAt = new Date().getTime();
  const executionToken = randomUUID();
  const ip = getIP(new Request("http://localhost", { headers: requestHeaders }), { advanced: { ipAddress: { ipAddressHeaders: ["x-forwarded-for"] } } }) ?? null;
  const cutoff = cleanupRetentionCutoff(executionAt, env.CUSTOMER_RETENTION_MONTHS);
  const redactedPreview = JSON.stringify({
    version: 1,
    optionId: preview.optionId,
    generatedAt: preview.generatedAt,
    executedAt: executionAt,
    executionToken,
    selectedCustomerCount: preview.selectedCustomerCount,
    excludedCustomerCount: preview.excludedCustomerCount,
    estimatedR2Bytes: preview.estimatedR2Bytes,
    estimatedD1Bytes: preview.estimatedD1Bytes,
    estimatedTotalBytes: preview.estimatedTotalBytes,
    d1RowsToRemove: preview.d1RowsToRemove,
    filesToRemove: preview.filesToRemove,
    publicBlobFilesAffected: 0,
  });
  const customerFilter = "customer_id IN (SELECT value FROM json_each(?))";
  const bookingFilter = "booking_id IN (SELECT value FROM json_each(?))";
  const jobExecutionGuard = "EXISTS (SELECT 1 FROM cleanup_jobs WHERE id = ? AND status = 'executed' AND executed_at = ? AND json_extract(preview_json, '$.executionToken') = ?)";
  const customerIdsJson = current.customerIdsJson;
  const bookingIdsJson = current.bookingIdsJson;
  const r2KeysJson = current.r2KeysJson;
  const bookingCount = preview.manifest.bookingIds.length;
  const fileCount = preview.manifest.r2Files.length;
  const unsafeBookingStatuses = "'pending','awaiting_verification','awaiting_payment','confirmed','vehicle_handed_over','ongoing'";
  const paymentReviewChecks = ["disput", "chargeback", "refund", "review", "fraud"]
    .map((term) => `LOWER(p.status) LIKE '%${term}%'`).join(" OR ");
  let batchResults;
  try {
    batchResults = await runD1AtomicBatch([
    {
      sql: `UPDATE cleanup_jobs SET status = 'executed', executed_at = ?, preview_json = ?
        WHERE id = ? AND status = 'confirmed'
          AND (SELECT COUNT(*) FROM bookings WHERE ${customerFilter}) = ?
          AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.${customerFilter} AND b.id NOT IN (SELECT value FROM json_each(?)))
          AND NOT EXISTS (
            SELECT 1 FROM bookings b WHERE b.${customerFilter} AND (
              b.status IN (${unsafeBookingStatuses})
              OR (b.start_at > ? AND b.status NOT IN ('cancelled','rejected','returned','completed'))
              OR b.payment_status IN ('unpaid','partial','refunded') OR b.amount_received < b.total_amount
              OR EXISTS (SELECT 1 FROM payments p WHERE p.booking_id = b.id AND (${paymentReviewChecks}))
            )
          )
          AND NOT EXISTS (SELECT 1 FROM customers c WHERE c.id IN (SELECT value FROM json_each(?)) AND c.created_at > ?)
          AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.${customerFilter} AND MAX(b.updated_at, CASE WHEN b.status IN ('cancelled','rejected') THEN b.updated_at ELSE b.end_at END) > ?)
          AND (SELECT COUNT(*) FROM booking_documents WHERE ${bookingFilter} AND deleted_at IS NULL) = ?
          AND NOT EXISTS (SELECT 1 FROM booking_documents d WHERE d.${bookingFilter} AND d.deleted_at IS NULL AND d.r2_key NOT IN (SELECT value FROM json_each(?)))
        RETURNING id`,
      params: [
        executionAt, redactedPreview, job.id,
        customerIdsJson, bookingCount,
        customerIdsJson, bookingIdsJson,
        customerIdsJson, executionAt,
        customerIdsJson, cutoff,
        customerIdsJson, cutoff,
        bookingIdsJson, fileCount,
        bookingIdsJson, r2KeysJson,
      ],
      returnsRows: true,
    },
    ...["booking_documents", "booking_tech", "booking_addons", "payments", "booking_activity"].map((table) => ({
      sql: `DELETE FROM ${table} WHERE ${bookingFilter} AND ${jobExecutionGuard}`,
      params: [bookingIdsJson, job.id, executionAt, executionToken],
    })),
    {
      sql: `DELETE FROM bookings WHERE id IN (SELECT value FROM json_each(?)) AND ${jobExecutionGuard}`,
      params: [bookingIdsJson, job.id, executionAt, executionToken],
    },
    {
      sql: `DELETE FROM customers WHERE id IN (SELECT value FROM json_each(?)) AND ${jobExecutionGuard}`,
      params: [customerIdsJson, job.id, executionAt, executionToken],
    },
    {
      sql: `INSERT INTO admin_audit_log (id, admin_id, action, target_type, target_id, ip, details_json, created_at)
        SELECT ?, ?, 'storage.cleanup_executed', 'cleanup_job', ?, ?, ?, ? WHERE ${jobExecutionGuard}`,
      params: [randomUUID(), session.user.id, job.id, ip, JSON.stringify({
        option: preview.optionId, customerCount: preview.selectedCustomerCount,
        bookingCount, fileCount, estimatedR2Bytes: preview.estimatedR2Bytes,
      }), executionAt, job.id, executionAt, executionToken],
    },
    ]);
  } catch {
    const [latest] = await db.select({ status: cleanupJobs.status }).from(cleanupJobs).where(eq(cleanupJobs.id, job.id)).limit(1);
    if (latest?.status === "executed") redirect("/admin/storage?cleanupExecuted=1");
    cleanupError(job.id, "database");
  }
  const firstResult = batchResults[0];
  if (!firstResult?.rows.length) cleanupError(job.id, "stale_after_r2");
  revalidatePath("/admin/storage");
  revalidatePath("/admin");
  redirect("/admin/storage?cleanupExecuted=1");
}
