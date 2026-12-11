"use client";

import { useActionState } from "react";
import { endServiceEarly, initialServiceBlockActionState, updateServiceCompletionDate } from "@/app/admin/no-service/actions";

const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";

export function ServiceCompletionDateForm({ serviceBlockId, currentCompletionDate, minDate }: { serviceBlockId: string; currentCompletionDate: string; minDate: string }) {
  const [state, action, pending] = useActionState(updateServiceCompletionDate, initialServiceBlockActionState);
  return <form action={action} className="space-y-2">
    <input type="hidden" name="serviceBlockId" value={serviceBlockId} />
    <label className="block text-sm font-medium">Change expected completion date<input className={inputClass} name="completionDate" type="date" min={minDate} required defaultValue={currentCompletionDate} /></label>
    {state.error && <p role="alert" className="text-sm font-medium text-accent">{state.error}</p>}
    {state.success && <p role="status" className="text-sm font-medium">{state.success}</p>}
    <button type="submit" disabled={pending} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-border bg-bg-alt px-4 text-sm font-semibold disabled:opacity-60">{pending ? "Saving…" : "Update date"}</button>
  </form>;
}

export function EndServiceEarlyForm({ serviceBlockId, canEnd }: { serviceBlockId: string; canEnd: boolean }) {
  const [state, action, pending] = useActionState(endServiceEarly, initialServiceBlockActionState);
  return <form action={action} className="flex flex-col items-start justify-end gap-2">
    <input type="hidden" name="serviceBlockId" value={serviceBlockId} />
    <p className="text-sm font-medium">End this service period early</p>
    {state.error && <p role="alert" className="text-sm font-medium text-accent">{state.error}</p>}
    {state.success && <p role="status" className="text-sm font-medium">{state.success}</p>}
    <button type="submit" disabled={!canEnd || pending} className="inline-flex min-h-10 items-center justify-center rounded-xl bg-btn px-4 text-sm font-semibold text-btn-text disabled:cursor-not-allowed disabled:opacity-50">{pending ? "Ending…" : "End service now"}</button>
  </form>;
}
