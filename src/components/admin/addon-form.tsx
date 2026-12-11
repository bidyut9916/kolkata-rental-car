"use client";

import { useActionState } from "react";
import { initialAddonFormState, updateAddon } from "@/app/admin/pricing/addons/actions";

type AddonData = { id: string; name: string; description: string; price: number; isEnabled: boolean };
const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";

export function AddonForm({ addon }: { addon: AddonData }) {
  const [state, action, pending] = useActionState(updateAddon, initialAddonFormState);
  return <form action={action} className="rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
    <input type="hidden" name="addonId" value={addon.id} />
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-medium">Add-on name
        <input className={inputClass} name="name" required minLength={2} maxLength={100} defaultValue={addon.name} />
      </label>
      <label className="block text-sm font-medium">Price (whole INR)
        <input className={inputClass} name="price" type="number" min="0" max="10000000" step="1" required defaultValue={addon.price} />
      </label>
      <label className="block text-sm font-medium sm:col-span-2">Description
        <textarea className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3 py-2 text-base focus-visible:outline-accent" name="description" required minLength={2} maxLength={500} rows={3} defaultValue={addon.description} />
      </label>
      <label className="block text-sm font-medium">Availability
        <select className={inputClass} name="enabled" defaultValue={addon.isEnabled ? "true" : "false"}>
          <option value="true">Enabled for customers</option>
          <option value="false">Disabled</option>
        </select>
      </label>
      <div className="flex items-end sm:justify-end">
        <button type="submit" disabled={pending} className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60 sm:w-auto">{pending ? "Saving..." : "Save add-on"}</button>
      </div>
    </div>
    {(state.error || state.success) && <p role={state.error ? "alert" : "status"} className={`mt-3 text-sm font-medium ${state.error ? "text-accent" : "text-text-muted"}`}>{state.error ?? state.success}</p>}
  </form>;
}
