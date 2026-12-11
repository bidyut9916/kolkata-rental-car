"use client";

import { useActionState } from "react";
import { initialPricingSettingsFormState, savePricingSettings } from "@/app/admin/pricing/actions";

type PricingSettingsData = {
  extraHourRate: number;
  extraHourCapRule: "daily_rate" | "uncapped";
  minRentalHours: number;
  bufferHours: number;
  additionalDriverFee: number;
  additionalDriverEnabled: boolean;
  cancellationRulesJson: Record<string, unknown>;
};

const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";
const labelClass = "block text-sm font-medium";

export function PricingSettingsForm({ settings }: { settings: PricingSettingsData }) {
  const [state, action, pending] = useActionState(savePricingSettings, initialPricingSettingsFormState);

  return <form action={action} className="space-y-6 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
    {(state.error || state.success) && <p role={state.error ? "alert" : "status"} className={`rounded-xl border p-3 text-sm font-medium ${state.error ? "border-accent bg-bg-alt text-accent" : "border-border bg-bg-alt text-text"}`}>{state.error ?? state.success}</p>}

    <section aria-labelledby="pricing-rental-heading" className="space-y-4">
      <div><h2 id="pricing-rental-heading" className="text-lg font-bold">Rental pricing rules</h2><p className="mt-1 text-sm text-text-muted">Money values are whole rupees. Per-car day rates are managed with each car.</p></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className={labelClass}>Extra-hour rate (INR)<input className={inputClass} name="extraHourRate" type="number" min="0" max="10000000" step="1" required defaultValue={settings.extraHourRate} /></label>
        <label className={labelClass}>Extra-hour cap rule<select className={inputClass} name="extraHourCapRule" defaultValue={settings.extraHourCapRule}><option value="daily_rate">Cap at one daily rate</option><option value="uncapped">No cap</option></select></label>
        <label className={labelClass}>Minimum rental (hours)<input className={inputClass} name="minRentalHours" type="number" min="1" max="720" step="1" required defaultValue={settings.minRentalHours} /></label>
        <label className={labelClass}>Buffer between bookings (hours)<input className={inputClass} name="bufferHours" type="number" min="0" max="168" step="1" required defaultValue={settings.bufferHours} /></label>
      </div>
    </section>

    <section aria-labelledby="pricing-driver-heading" className="space-y-4 border-t border-border pt-5">
      <div><h2 id="pricing-driver-heading" className="text-lg font-bold">Additional driver</h2><p className="mt-1 text-sm text-text-muted">Set the fee and whether customers can select this option.</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>Additional-driver fee (INR)<input className={inputClass} name="additionalDriverFee" type="number" min="0" max="10000000" step="1" required defaultValue={settings.additionalDriverFee} /></label>
        <label className={labelClass}>Availability<select className={inputClass} name="additionalDriverEnabled" defaultValue={settings.additionalDriverEnabled ? "true" : "false"}><option value="false">Disabled</option><option value="true">Enabled</option></select></label>
      </div>
    </section>

    <section aria-labelledby="pricing-cancellation-heading" className="space-y-3 border-t border-border pt-5">
      <div><h2 id="pricing-cancellation-heading" className="text-lg font-bold">Cancellation rules</h2><p className="mt-1 text-sm text-text-muted">Store cancellation rules as a JSON object. This task saves the settings; terms versioning is managed separately.</p></div>
      <label htmlFor="cancellation-rules" className="sr-only">Cancellation rules JSON</label>
      <textarea id="cancellation-rules" name="cancellationRules" rows={7} maxLength={10000} required defaultValue={JSON.stringify(settings.cancellationRulesJson ?? {}, null, 2)} className="w-full rounded-xl border border-border bg-bg px-3 py-2 font-mono text-sm focus-visible:outline-accent" />
      <p className="text-xs text-text-muted">Use a valid JSON object. For example: <code className="rounded bg-bg-alt px-1">{"{ \"noticeHours\": 24 }"}</code></p>
    </section>

    <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60">{pending ? "Saving..." : "Save pricing settings"}</button>
  </form>;
}
