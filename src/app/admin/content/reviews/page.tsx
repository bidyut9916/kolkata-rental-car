import Link from "next/link";
import { asc, desc } from "drizzle-orm";
import { headers } from "next/headers";
import { DeleteReviewForm } from "@/components/admin/delete-review-form";
import { ReviewForm } from "@/components/admin/review-form";
import { ReviewSummaryForm } from "@/components/admin/review-summary-form";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { reviewSummary, reviews } from "@/lib/db/app-schema";

export default async function AdminReviewsPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const [entries, [storedSummary]] = await Promise.all([
    db.select().from(reviews).orderBy(asc(reviews.sortOrder), desc(reviews.reviewDate)),
    db.select().from(reviewSummary).limit(1),
  ]);
  const summary = storedSummary ?? {
    avgRating: 0,
    reviewCount: 0,
    writeReviewUrl: null,
    readAllUrl: null,
    mode: "computed" as const,
  };

  return <div className="mx-auto w-full max-w-6xl space-y-6">
    <div className="flex flex-wrap gap-3"><Link href="/admin" className="inline-flex min-h-11 items-center font-semibold text-accent">← Dashboard</Link><Link href="/admin/content/homepage" className="inline-flex min-h-11 items-center font-semibold text-accent">Edit hero and How it works</Link><Link href="/admin/content/contact" className="inline-flex min-h-11 items-center font-semibold text-accent">Edit contact and footer</Link><Link href="/admin/content/handovers" className="inline-flex min-h-11 items-center font-semibold text-accent">Manage handover photos</Link><Link href="/admin/content/spots" className="inline-flex min-h-11 items-center font-semibold text-accent">Manage famous spots</Link></div>
    <header>
      <p className="text-sm font-semibold text-accent">Website Content Management</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Google reviews</h1>
      <p className="mt-2 text-sm text-text-muted">Manage review cards and the rating summary shown on the homepage.</p>
    </header>

    <ReviewSummaryForm summary={summary} />
    <ReviewForm />

    <section aria-labelledby="review-list-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="review-list-heading" className="text-xl font-bold">Reviews</h2><p className="mt-1 text-sm text-text-muted">{entries.length} total · ordered by display order, then review date.</p></div></div>
      {entries.length === 0 ? <div className="rounded-2xl border border-border bg-bg p-5 text-sm text-text-muted">No review cards have been added yet.</div> : entries.map((review) => <article key={review.id} className="space-y-3 rounded-2xl border border-border bg-bg p-3 sm:p-4">
        <ReviewForm review={review} />
        <div className="flex justify-end border-t border-border pt-3"><DeleteReviewForm reviewId={review.id} /></div>
      </article>)}
    </section>
  </div>;
}
