"use client";

import { useActionState } from "react";
import { deleteReview, initialReviewActionState } from "@/app/admin/content/reviews/actions";

export function DeleteReviewForm({ reviewId }: { reviewId: string }) {
  const [state, action, pending] = useActionState(deleteReview, initialReviewActionState);
  return <form action={action} className="flex flex-wrap items-center gap-3">
    <input type="hidden" name="reviewId" value={reviewId} />
    <button type="submit" disabled={pending} onClick={(event) => {
      if (!window.confirm("Delete this review? This action cannot be undone.")) event.preventDefault();
    }} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold text-accent hover:bg-bg-alt disabled:opacity-60">{pending ? "Deleting…" : "Delete review"}</button>
    {(state.error || state.success) && <p role={state.error ? "alert" : "status"} className={`text-sm ${state.error ? "text-accent" : "text-text-muted"}`}>{state.error ?? state.success}</p>}
  </form>;
}
