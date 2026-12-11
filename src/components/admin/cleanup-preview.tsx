import Link from "next/link";
import { executeCleanupPreview } from "@/app/admin/storage/actions";
import type { CleanupPreviewView } from "@/lib/storage/cleanup-preview-schema";
import { CLEANUP_OPTIONS } from "@/lib/storage/cleanup-eligibility";

const reasonLabels: Record<string, string> = {
  active_or_upcoming_booking: "Active or upcoming booking",
  unpaid_or_outstanding: "Unpaid or outstanding balance",
  payment_review: "Refund, dispute, chargeback, or payment review",
  retention_window: "Inside the retention period",
};

function formatBytes(bytes: number | null) {
  if (bytes == null) return "Unavailable";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = -1;
  do { value /= 1024; unit += 1; } while (value >= 1024 && unit < units.length - 1);
  return `${value.toLocaleString("en-IN", { maximumFractionDigits: 1 })} ${units[unit]}`;
}

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(timestamp);
}

export function CleanupPreview({ jobId, preview }: { jobId: string; preview: CleanupPreviewView }) {
  const option = CLEANUP_OPTIONS.find(({ id }) => id === preview.optionId);
  return <section aria-labelledby="cleanup-preview-title" className="space-y-5 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-sm font-semibold text-accent">Preview only</p><h2 id="cleanup-preview-title" className="mt-1 text-xl font-bold">Cleanup preview</h2><p className="mt-1 text-sm text-text-muted">{option?.label} · generated {formatDate(preview.generatedAt)}.</p></div>
      <Link href="/admin/storage" className="inline-flex min-h-10 items-center font-semibold text-accent">Create another preview</Link>
    </div>
    <p role="status" className="rounded-xl border border-border bg-bg-alt p-3 text-sm font-medium">No customer data has been deleted. A separate confirmed action is required to execute cleanup.</p>

    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        ["Eligible customers", preview.eligibleCount],
        ["Selected customers", preview.selectedCustomerCount],
        ["Excluded customers", preview.excludedCustomerCount],
        ["Files to remove", preview.filesToRemove],
        ["R2 document bytes", formatBytes(preview.estimatedR2Bytes)],
        ["Estimated D1 bytes", formatBytes(preview.estimatedD1Bytes)],
        ["Estimated total", formatBytes(preview.estimatedTotalBytes)],
        ["D1 rows to remove", preview.d1RowsToRemove],
      ].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-border bg-bg-alt p-3"><dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</dt><dd className="mt-1 text-lg font-bold tabular-nums">{typeof value === "number" ? value.toLocaleString("en-IN") : value}</dd></div>)}
    </dl>
    <p className="text-xs leading-5 text-text-muted">R2 bytes use document metadata. D1 recovery is an estimate based on average bytes per row; database file size may not shrink immediately after deletion. Public Blob media is not customer-linked and is excluded ({preview.publicBlobFilesAffected} files affected).</p>

    <div className="space-y-3">
      <h3 className="text-lg font-bold">Selected customers and booking history</h3>
      {preview.selectedCustomers.length === 0 ? <p className="rounded-xl border border-border p-4 text-sm text-text-muted">This option selects no customers under the current eligibility rules.</p> : preview.selectedCustomers.map((customer) => <article key={customer.id} className="space-y-3 rounded-xl border border-border p-4">
        <div className="flex flex-wrap justify-between gap-2"><div><h4 className="font-semibold">{customer.name}</h4><p className="text-xs text-text-muted">Customer ID: {customer.id} · Last activity {formatDate(customer.lastActivityAt)}</p></div><p className="text-sm text-text-muted">{customer.bookingCount} booking(s)</p></div>
        {customer.bookings.length > 0 && <div className="space-y-2"><h5 className="text-sm font-semibold">Booking history</h5><ul className="space-y-2">{customer.bookings.map((booking) => <li key={booking.bookingRef} className="rounded-lg bg-bg-alt p-3 text-sm"><p className="font-semibold">{booking.bookingRef} · {booking.status.replaceAll("_", " ")}</p><p className="mt-1 text-text-muted">{formatDate(booking.startAt)} – {formatDate(booking.endAt)} · Payment {booking.paymentStatus} · INR {booking.amountReceived.toLocaleString("en-IN")} received of INR {booking.totalAmount.toLocaleString("en-IN")}</p></li>)}</ul></div>}
        <div><h5 className="text-sm font-semibold">Private R2 files</h5>{customer.files.length === 0 ? <p className="mt-1 text-sm text-text-muted">No active document files.</p> : <ul className="mt-1 space-y-1">{customer.files.map((file, index) => <li key={`${file.bookingRef}-${file.type}-${index}`} className="text-sm text-text-muted">{file.type.replaceAll("_", " ")} · {file.bookingRef} · {formatBytes(file.sizeBytes)} · added {formatDate(file.createdAt)}</li>)}</ul>}</div>
        <p className="text-xs text-text-muted">Estimated D1 rows: {customer.estimatedD1Rows.toLocaleString("en-IN")} · Estimated D1 bytes: {formatBytes(customer.estimatedD1Bytes)}</p>
      </article>)}
    </div>

    <div className="space-y-3">
      <h3 className="text-lg font-bold">Excluded customers</h3>
      {preview.excludedCustomers.length === 0 ? <p className="rounded-xl border border-border p-4 text-sm text-text-muted">No customers were excluded by the current rules.</p> : <div className="max-h-96 space-y-2 overflow-y-auto rounded-xl border border-border p-3">{preview.excludedCustomers.map((customer) => <article key={customer.id} className="rounded-lg bg-bg-alt p-3"><h4 className="font-semibold">{customer.name}</h4><p className="text-xs text-text-muted">Customer ID: {customer.id} · Last activity {formatDate(customer.lastActivityAt)} · {customer.bookingCount} booking(s)</p><ul className="mt-2 flex flex-wrap gap-2">{customer.reasons.map((reason) => <li key={reason} className="rounded-full border border-border bg-bg px-2.5 py-1 text-xs">{reasonLabels[reason] ?? reason}</li>)}</ul></article>)}</div>}
    </div>
    {preview.selectedCustomerCount > 0 && <section aria-labelledby="cleanup-confirmation-title" className="space-y-3 rounded-xl border border-accent/40 bg-accent/5 p-4">
      <div><h3 id="cleanup-confirmation-title" className="font-bold">Final confirmation required</h3><p className="mt-1 text-sm leading-6">Execution deletes and verifies the listed private R2 files first, then removes the selected customer and booking rows from D1. If any R2 deletion cannot be verified, the D1 deletion will not start.</p><p className="mt-2 text-sm">Type <strong>DELETE {preview.selectedCustomerCount} CUSTOMERS</strong> to confirm this exact preview.</p></div>
      <form action={executeCleanupPreview} className="space-y-3">
        <input type="hidden" name="jobId" value={jobId} />
        <label className="block text-sm font-medium">Confirmation phrase<input className="mt-1.5 min-h-11 w-full max-w-md rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent" name="confirmation" required maxLength={100} autoComplete="off" /></label>
        <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-btn-text">Delete these {preview.selectedCustomerCount} customers</button>
      </form>
    </section>}
  </section>;
}
