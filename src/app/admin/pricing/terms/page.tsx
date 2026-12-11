import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { TermsDraftForm } from "@/components/admin/terms-draft-form";
import { PublishTermsForm } from "@/components/admin/publish-terms-form";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { termsDrafts, termsVersions } from "@/lib/db/app-schema";
import { normalizeTermsSectionContent, termsSectionDefinitions } from "@/lib/terms/sections";

type GeneratedChange = { section: string; label: string; previousValue: string; newValue: string };

function readGeneratedChanges(value: unknown): GeneratedChange[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
    const change = item as Record<string, unknown>;
    if (typeof change.section !== "string" || typeof change.label !== "string"
      || typeof change.previousValue !== "string" || typeof change.newValue !== "string") return [];
    return [{ section: change.section, label: change.label, previousValue: change.previousValue, newValue: change.newValue }];
  });
}

function formatDate(timestamp: number | null) {
  if (timestamp == null) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(timestamp);
}

export default async function AdminTermsPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const [[latestDraft], [currentVersion], versionHistory] = await Promise.all([
    db.select({ id: termsDrafts.id, content: termsDrafts.contentJson, changes: termsDrafts.generatedFromChangesJson, createdAt: termsDrafts.createdAt })
      .from(termsDrafts).orderBy(desc(termsDrafts.createdAt)).limit(1),
    db.select({ versionNo: termsVersions.versionNo, content: termsVersions.contentJson, publishedAt: termsVersions.publishedAt })
      .from(termsVersions).where(eq(termsVersions.isCurrent, true)).limit(1),
    db.select({ id: termsVersions.id, versionNo: termsVersions.versionNo, publishedAt: termsVersions.publishedAt, isCurrent: termsVersions.isCurrent })
      .from(termsVersions).orderBy(desc(termsVersions.versionNo)).limit(10),
  ]);
  const initialContent = latestDraft?.content ?? currentVersion?.content ?? {};
  const generatedChanges = readGeneratedChanges(latestDraft?.changes);

  return <div className="mx-auto max-w-5xl space-y-6">
    <div className="flex flex-wrap items-center gap-3">
      <Link href="/admin/pricing" className="inline-flex min-h-11 items-center font-semibold text-accent">← Pricing settings</Link>
      <Link href="/admin/pricing/addons" className="inline-flex min-h-11 items-center font-semibold text-accent">Manage add-ons →</Link>
    </div>
    <header>
      <p className="text-sm font-semibold text-accent">Pricing, Add-ons & Terms</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Booking terms editor</h1>
      <p className="mt-2 text-sm text-text-muted">Edit the eight policy sections. Saving creates a draft; customers continue to see the current published version.</p>
    </header>

    <section aria-label="Terms version status" className="grid gap-3 sm:grid-cols-2">
      <article className="rounded-xl border border-border bg-bg p-4"><h2 className="text-xs font-semibold uppercase tracking-wide text-text-muted">Current published version</h2><p className="mt-2 font-semibold">{currentVersion ? `Version ${currentVersion.versionNo}` : "No version published"}</p><p className="mt-1 text-sm text-text-muted">{currentVersion ? `Published ${formatDate(currentVersion.publishedAt)}` : "Customers cannot submit a booking until terms are published."}</p></article>
      <article className="rounded-xl border border-border bg-bg p-4"><h2 className="text-xs font-semibold uppercase tracking-wide text-text-muted">Latest draft</h2><p className="mt-2 font-semibold">{latestDraft ? "Saved draft" : "No saved draft"}</p><p className="mt-1 text-sm text-text-muted">{latestDraft ? `Saved ${formatDate(latestDraft.createdAt)}` : "The editor is initialized from the current published terms."}</p></article>
    </section>

    {latestDraft && <PublishTermsForm draftId={latestDraft.id} />}

    <section aria-labelledby="terms-version-history" className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <h2 id="terms-version-history" className="text-lg font-bold">Published version history</h2>
      {versionHistory.length === 0 ? <p className="mt-2 text-sm text-text-muted">No versions have been published.</p> : <ol className="mt-3 divide-y divide-border">
        {versionHistory.map((version) => <li key={version.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span className="font-semibold">Version {version.versionNo}{version.isCurrent ? " · Current" : ""}</span>
          <time className="text-sm text-text-muted" dateTime={version.publishedAt == null ? undefined : new Date(version.publishedAt).toISOString()}>{formatDate(version.publishedAt)}</time>
        </li>)}
      </ol>}
    </section>

    {generatedChanges.length > 0 && <section aria-labelledby="terms-revision-preview" className="rounded-2xl border border-accent/30 bg-bg-alt p-4 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-wide text-accent">Generated draft preview · Admin review required</p>
      <h2 id="terms-revision-preview" className="mt-1 text-lg font-bold">Pricing changes proposed for the terms</h2>
      <ul className="mt-3 space-y-3">
        {generatedChanges.map((change, index) => {
          const title = termsSectionDefinitions.find(({ key }) => key === change.section)?.title ?? "Booking terms";
          return <li key={`${change.section}-${change.label}-${index}`} className="rounded-xl border border-border bg-bg p-3">
            <p className="text-xs font-semibold text-text-muted">{title}</p>
            <p className="mt-1 font-semibold">{change.label}</p>
            <p className="mt-1 break-words text-sm text-text-muted">{change.previousValue} <span aria-hidden="true">→</span> {change.newValue}</p>
          </li>;
        })}
      </ul>
      <p className="mt-3 text-sm text-text-muted">The proposals are included in the editable draft below. Review the wording before publishing; customers still see the current published version.</p>
    </section>}

    <TermsDraftForm content={normalizeTermsSectionContent(initialContent)} />
  </div>;
}
