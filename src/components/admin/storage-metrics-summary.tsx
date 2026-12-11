import Link from "next/link";

export type StorageSnapshotView = {
  service: "r2" | "d1" | "blob";
  usedBytes: number;
  limitBytes: number;
  objectCount: number;
  checkedAt: number;
};

const serviceLabels = { r2: "R2 document storage", d1: "D1 database", blob: "Vercel Blob" } as const;

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes;
  let index = -1;
  do { value /= 1024; index += 1; } while (value >= 1024 && index < units.length - 1);
  return `${value.toLocaleString("en-IN", { maximumFractionDigits: 1 })} ${units[index]}`;
}

function formatCheckedAt(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(timestamp);
}

export function StorageMetricsSummary({ snapshots, warningPercent, compact = false }: {
  snapshots: StorageSnapshotView[];
  warningPercent: number;
  compact?: boolean;
}) {
  const services = ["r2", "d1", "blob"] as const;
  const latest = new Map(snapshots.map((snapshot) => [snapshot.service, snapshot]));
  const thresholdReached = services.some((service) => {
    const snapshot = latest.get(service);
    return snapshot != null && snapshot.usedBytes / snapshot.limitBytes * 100 >= warningPercent;
  });

  return <section aria-labelledby={compact ? "storage-widget-title" : "storage-metrics-title"} className="space-y-3 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 id={compact ? "storage-widget-title" : "storage-metrics-title"} className="text-lg font-bold">Storage usage</h2><p className="mt-1 text-sm text-text-muted">Latest R2, D1, and Vercel Blob measurements.</p></div>
      {compact && <Link href="/admin/storage" className="inline-flex min-h-10 items-center font-semibold text-accent">View details</Link>}
    </div>
    {thresholdReached && <p role="status" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-semibold text-accent">Storage usage has reached the {warningPercent}% warning threshold. Review cleanup options.</p>}
    <div className={`grid gap-3 ${compact ? "md:grid-cols-3" : "lg:grid-cols-3"}`}>
      {services.map((service) => {
        const snapshot = latest.get(service);
        if (!snapshot) return <article key={service} className="rounded-xl border border-border bg-bg-alt p-4"><h3 className="font-semibold">{serviceLabels[service]}</h3><p className="mt-2 text-sm text-text-muted">Metrics have not been collected yet.</p></article>;
        const percent = snapshot.usedBytes / snapshot.limitBytes * 100;
        const remainingBytes = Math.max(0, snapshot.limitBytes - snapshot.usedBytes);
        return <article key={service} className="rounded-xl border border-border bg-bg-alt p-4">
          <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{serviceLabels[service]}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${percent >= warningPercent ? "bg-accent/10 text-accent" : "bg-bg text-text-muted"}`}>{percent.toFixed(1)}%</span></div>
          <p className="mt-3 text-sm"><span className="font-semibold">Used:</span> {formatBytes(snapshot.usedBytes)} / {formatBytes(snapshot.limitBytes)}</p>
          <p className="mt-1 text-sm text-text-muted"><span className="font-semibold">Remaining:</span> {formatBytes(remainingBytes)}</p>
          <p className="mt-1 text-sm text-text-muted"><span className="font-semibold">{service === "d1" ? "Rows" : "Objects"}:</span> {snapshot.objectCount.toLocaleString("en-IN")}</p>
          <p className="mt-2 text-xs text-text-muted">Updated {formatCheckedAt(snapshot.checkedAt)}</p>
        </article>;
      })}
    </div>
    {!compact && <p className="text-xs leading-5 text-text-muted">D1 “used” is the database file size; its count is total rows across non-system tables. All values use the most recent successful snapshot.</p>}
  </section>;
}
