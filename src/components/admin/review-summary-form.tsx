"use client";

import { useActionState } from "react";
import { initialReviewActionState, saveReviewSummary } from "@/app/admin/content/reviews/actions";

type SummaryData = { avgRating: number; reviewCount: number; writeReviewUrl: string | null; readAllUrl: string | null; mode: "manual" | "computed" };
const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";

export function ReviewSummaryForm({ summary }: { summary: SummaryData }) {
  const [state, action, pending] = useActionState(saveReviewSummary, initialReviewActionState);
  return <form action={action} className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
    <div><h2 className="text-lg font-bold">Google review summary</h2><p className="mt-1 text-sm text-text-muted">Choose manual values or calculate the average and count from enabled reviews. Google profile links are shared in either mode.</p></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-medium">Summary mode<select className={inputClass} name="mode" defaultValue={summary.mode}><option value="computed">Compute from enabled reviews</option><option value="manual">Use manual rating and count</option></select></label>
      <label className="block text-sm font-medium">Manual average rating<input className={inputClass} name="avgRating" type="number" min="0" max="5" step="0.1" required defaultValue={summary.avgRating} /></label>
      <label className="block text-sm font-medium">Manual review count<input className={inputClass} name="reviewCount" type="number" min="0" max="100000000" step="1" required defaultValue={summary.reviewCount} /></label>
      <label className="block text-sm font-medium">Write a review URL<input className={inputClass} name="writeReviewUrl" type="url" maxLength={2000} defaultValue={summary.writeReviewUrl ?? ""} placeholder="https://..." /></label>
      <label className="block text-sm font-medium sm:col-span-2">Read all reviews URL<input className={inputClass} name="readAllUrl" type="url" maxLength={2000} defaultValue={summary.readAllUrl ?? ""} placeholder="https://..." /></label>
    </div>
    {state.error && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">{state.error}</p>}
    {state.success && <p role="status" className="text-sm font-medium text-text-muted">{state.success}</p>}
    <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60">{pending ? "Saving summary…" : "Save summary"}</button>
  </form>;
}
