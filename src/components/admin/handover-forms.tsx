"use client";

import Image from "next/image";
import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import {
  deleteHandover,
  initialHandoverActionState,
  saveHandover,
  saveHandoverSection,
} from "@/app/admin/content/handovers/actions";
import { uploadAdminMedia } from "@/lib/uploads/blob-client";

type HandoverData = {
  id: string;
  customerName: string;
  carName: string;
  customerPhotoUrl: string;
  carPhotoUrl: string;
  caption: string | null;
  permissionConfirmed: boolean | null;
  isEnabled: boolean | null;
  sortOrder: number;
};

const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";
const labelClass = "block text-sm font-medium";

export function HandoverForm({ handover }: { handover?: HandoverData }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [customerPhoto, setCustomerPhoto] = useState<File | null>(null);
  const [carPhoto, setCarPhoto] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const [state, dispatch] = useActionState(saveHandover, initialHandoverActionState);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError("");
    if (!formRef.current) return;
    setUploading(true);
    try {
      const formData = new FormData(formRef.current);
      if (customerPhoto) formData.set("customerPhotoUrl", (await uploadAdminMedia(customerPhoto, "handovers")).url);
      if (carPhoto) formData.set("carPhotoUrl", (await uploadAdminMedia(carPhoto, "handovers")).url);
      startTransition(() => dispatch(formData));
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The handover photos could not be uploaded. Try again.");
    } finally {
      setUploading(false);
    }
  }

  const busy = uploading || pending;
  const permissionConfirmed = handover?.permissionConfirmed ?? false;
  return <form ref={formRef} onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
    <input type="hidden" name="handoverId" value={handover?.id ?? ""} />
    <header><h3 className="text-lg font-bold">{handover ? `Handover: ${handover.customerName} and ${handover.carName}` : "Add a handover"}</h3><p className="mt-1 text-sm text-text-muted">Customer photos stay hidden until permission is confirmed and the entry is enabled.</p></header>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={labelClass}>Customer name *<input className={inputClass} name="customerName" required minLength={2} maxLength={120} defaultValue={handover?.customerName ?? ""} /></label>
      <label className={labelClass}>Car name *<input className={inputClass} name="carName" required minLength={2} maxLength={120} defaultValue={handover?.carName ?? ""} /></label>
      <label className={labelClass}>Customer photo URL *<input className={inputClass} name="customerPhotoUrl" type="url" required maxLength={2000} defaultValue={handover?.customerPhotoUrl ?? ""} placeholder="https://..." /></label>
      <label className={labelClass}>Car photo URL *<input className={inputClass} name="carPhotoUrl" type="url" required maxLength={2000} defaultValue={handover?.carPhotoUrl ?? ""} placeholder="https://..." /></label>
      <label className={labelClass}>Upload customer photo<input className={`${inputClass} py-2`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setCustomerPhoto(event.currentTarget.files?.[0] ?? null)} /><span className="mt-1 block text-xs font-normal text-text-muted">{customerPhoto?.name ?? "JPG, PNG or WebP; uploaded to public website media."}</span></label>
      <label className={labelClass}>Upload car photo<input className={`${inputClass} py-2`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setCarPhoto(event.currentTarget.files?.[0] ?? null)} /><span className="mt-1 block text-xs font-normal text-text-muted">{carPhoto?.name ?? "JPG, PNG or WebP; uploaded to public website media."}</span></label>
      {(handover?.customerPhotoUrl || handover?.carPhotoUrl) && <div className="flex flex-wrap gap-3 sm:col-span-2">
        {handover.customerPhotoUrl && <Image src={handover.customerPhotoUrl} alt={`${handover.customerName} handover`} width={176} height={120} className="h-30 w-44 rounded-lg border border-border object-cover" unoptimized />}
        {handover.carPhotoUrl && <Image src={handover.carPhotoUrl} alt={`${handover.carName} handover car`} width={176} height={120} className="h-30 w-44 rounded-lg border border-border object-cover" unoptimized />}
      </div>}
      <label className={`${labelClass} sm:col-span-2`}>Caption<textarea className={`${inputClass} min-h-20 py-3`} name="caption" maxLength={500} rows={3} defaultValue={handover?.caption ?? ""} /></label>
      <label className={labelClass}>Display order *<input className={inputClass} name="sortOrder" type="number" min="0" max="100000" step="1" required defaultValue={handover?.sortOrder ?? 0} /></label>
      <label className={labelClass}>Visibility<select className={inputClass} name="enabled" defaultValue={String(handover?.isEnabled ?? false)}><option value="true">Enabled on homepage</option><option value="false">Hidden</option></select></label>
      <label className="flex min-h-11 items-start gap-3 rounded-xl border border-border bg-bg-alt p-3 text-sm leading-6 sm:col-span-2">
        <input type="checkbox" name="permissionConfirmed" value="true" defaultChecked={permissionConfirmed} className="mt-1 size-4 accent-accent" />
        <span><strong>Permission obtained</strong> — the customer gave permission to publish their identifiable photo.</span>
      </label>
    </div>
    {(uploadError || state.error) && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">{uploadError || state.error}</p>}
    {state.success && <p role="status" className="text-sm font-medium text-text-muted">{state.success}</p>}
    <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60">{uploading ? "Uploading photos…" : pending ? "Saving handover…" : handover ? "Save handover" : "Add handover"}</button>
  </form>;
}

export function DeleteHandoverForm({ handoverId }: { handoverId: string }) {
  const [state, action, pending] = useActionState(deleteHandover, initialHandoverActionState);
  return <form action={action} className="flex flex-wrap items-center gap-3">
    <input type="hidden" name="handoverId" value={handoverId} />
    <button type="submit" disabled={pending} onClick={(event) => {
      if (!window.confirm("Delete this handover entry? This action cannot be undone.")) event.preventDefault();
    }} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold text-accent hover:bg-bg-alt disabled:opacity-60">{pending ? "Deleting…" : "Delete entry"}</button>
    {(state.error || state.success) && <p role={state.error ? "alert" : "status"} className={`text-sm ${state.error ? "text-accent" : "text-text-muted"}`}>{state.error ?? state.success}</p>}
  </form>;
}

export function HandoverSectionToggle({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState(saveHandoverSection, initialHandoverActionState);
  return <form action={action} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
    <label className="flex min-h-11 flex-1 items-center gap-3 text-sm font-semibold"><input type="checkbox" name="enabled" value="true" defaultChecked={enabled} className="size-4 accent-accent" />Show the handover section on the homepage</label>
    <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:opacity-60">{pending ? "Saving…" : "Save section setting"}</button>
    {(state.error || state.success) && <p role={state.error ? "alert" : "status"} className={`basis-full text-sm ${state.error ? "text-accent" : "text-text-muted"}`}>{state.error ?? state.success}</p>}
  </form>;
}
