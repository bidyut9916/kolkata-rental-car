"use client";

import { useActionState } from "react";
import { initialPublishTermsState, publishTermsDraft } from "@/app/admin/pricing/terms/publish-actions";

export function PublishTermsForm({ draftId }: { draftId: string }) {
  const [state, action, pending] = useActionState(publishTermsDraft, initialPublishTermsState);

  return <form action={action} className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
    <input type="hidden" name="draftId" value={draftId} />
    <h2 className="font-bold">Publish latest saved draft</h2>
    <p className="mt-1 text-sm leading-6 text-text-muted">Publishing creates a new immutable version for future bookings. Existing bookings keep the version they accepted. Save your editor changes before publishing.</p>
    {state.error && <p role="alert" className="mt-3 rounded-xl border border-accent bg-bg-alt p-3 text-sm font-medium text-accent">{state.error}</p>}
    {state.success && <p role="status" className="mt-3 rounded-xl border border-border bg-bg-alt p-3 text-sm font-medium">{state.success}</p>}
    <button type="submit" disabled={pending} onClick={(event) => {
      if (!window.confirm("Publish this saved terms draft for new bookings? Existing bookings will keep their current version.")) event.preventDefault();
    }} className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60">
      {pending ? "Publishing..." : "Publish terms version"}
    </button>
  </form>;
}
