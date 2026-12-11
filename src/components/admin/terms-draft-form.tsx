"use client";

import { useActionState } from "react";
import { initialTermsDraftFormState, saveTermsDraft } from "@/app/admin/pricing/terms/actions";
import { termsSectionDefinitions, type TermsSectionContent } from "@/lib/terms/sections";

export function TermsDraftForm({ content }: { content: TermsSectionContent }) {
  const [state, action, pending] = useActionState(saveTermsDraft, initialTermsDraftFormState);

  return <form action={action} className="space-y-5">
    {termsSectionDefinitions.map(({ key, title }) => <section key={key} className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
      <label htmlFor={`terms-${key}`} className="block text-base font-bold">{title}
        <textarea id={`terms-${key}`} name={key} required minLength={5} maxLength={12000} rows={6} defaultValue={content[key]} className="mt-2 w-full rounded-xl border border-border bg-bg px-3 py-2 text-base font-normal leading-6 focus-visible:outline-accent" />
      </label>
    </section>)}

    {state.error && <p role="alert" className="rounded-xl border border-accent bg-bg-alt p-3 text-sm font-medium text-accent">{state.error}</p>}
    {state.success && <p role="status" className="rounded-xl border border-border bg-bg-alt p-3 text-sm font-medium">{state.success}</p>}
    <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60">{pending ? "Saving draft..." : "Save terms draft"}</button>
  </form>;
}
