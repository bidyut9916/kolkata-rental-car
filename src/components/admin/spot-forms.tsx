"use client";

import Image from "next/image";
import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import {
  deleteSpot,
  initialSpotActionState,
  saveSpot,
  saveSpotsSection,
} from "@/app/admin/content/spots/actions";
import { uploadAdminMedia } from "@/lib/uploads/blob-client";

type SpotData = {
  id: string;
  name: string;
  imageUrl: string;
  description: string;
  fromLabel: string;
  toLabel: string;
  distanceKm: number | null;
  mapsUrl: string | null;
  isEnabled: boolean | null;
  sortOrder: number;
};

const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";
const labelClass = "block text-sm font-medium";

export function SpotForm({ spot }: { spot?: SpotData }) {
  const formRef = useRef<HTMLFormElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const [state, dispatch] = useActionState(saveSpot, initialSpotActionState);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError("");
    if (!formRef.current) return;
    setUploading(true);
    try {
      const formData = new FormData(formRef.current);
      if (imageFile) formData.set("imageUrl", (await uploadAdminMedia(imageFile, "spots")).url);
      startTransition(() => dispatch(formData));
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The spot image could not be uploaded. Try again.");
    } finally {
      setUploading(false);
    }
  }

  const busy = uploading || pending;
  return <form ref={formRef} onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
    <input type="hidden" name="spotId" value={spot?.id ?? ""} />
    <header><h3 className="text-lg font-bold">{spot ? `Edit ${spot.name}` : "Add a famous spot"}</h3><p className="mt-1 text-sm text-text-muted">The route details and map link appear on the homepage card.</p></header>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={labelClass}>Spot name *<input className={inputClass} name="name" required minLength={2} maxLength={120} defaultValue={spot?.name ?? ""} /></label>
      <label className={labelClass}>Image URL *<input className={inputClass} name="imageUrl" type="url" required maxLength={2000} defaultValue={spot?.imageUrl ?? ""} placeholder="https://..." /></label>
      <label className={labelClass}>Upload image<input ref={imageRef} className={`${inputClass} py-2`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImageFile(event.currentTarget.files?.[0] ?? null)} /><span className="mt-1 block text-xs font-normal text-text-muted">{imageFile?.name ?? "JPG, PNG or WebP; uploaded to public website media."}</span></label>
      {spot?.imageUrl && <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-border sm:col-span-1"><Image src={spot.imageUrl} alt={`${spot.name} preview`} fill sizes="(max-width: 639px) 100vw, 50vw" className="object-cover" unoptimized /></div>}
      <label className={`${labelClass} sm:col-span-2`}>Description *<textarea className={`${inputClass} min-h-24 py-3`} name="description" required minLength={10} maxLength={2000} rows={4} defaultValue={spot?.description ?? ""} /></label>
      <label className={labelClass}>Route starting point *<input className={inputClass} name="fromLabel" required minLength={2} maxLength={120} defaultValue={spot?.fromLabel ?? ""} placeholder="Sealdah Station" /></label>
      <label className={labelClass}>Route destination *<input className={inputClass} name="toLabel" required minLength={2} maxLength={120} defaultValue={spot?.toLabel ?? ""} placeholder="Dakshineswar" /></label>
      <label className={labelClass}>Distance (km)<input className={inputClass} name="distanceKm" type="number" inputMode="decimal" min="0.1" max="10000" step="0.1" defaultValue={spot?.distanceKm ?? ""} /></label>
      <label className={labelClass}>Google Maps route URL<input className={inputClass} name="mapsUrl" type="url" maxLength={2000} defaultValue={spot?.mapsUrl ?? ""} placeholder="https://maps.google.com/..." /></label>
      <label className={labelClass}>Display order *<input className={inputClass} name="sortOrder" type="number" min="0" max="100000" step="1" required defaultValue={spot?.sortOrder ?? 0} /></label>
      <label className={labelClass}>Visibility<select className={inputClass} name="enabled" defaultValue={String(spot?.isEnabled ?? true)}><option value="true">Enabled on homepage</option><option value="false">Hidden</option></select></label>
    </div>
    {(uploadError || state.error) && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">{uploadError || state.error}</p>}
    {state.success && <p role="status" className="text-sm font-medium text-text-muted">{state.success}</p>}
    <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60">{uploading ? "Uploading image…" : pending ? "Saving spot…" : spot ? "Save spot" : "Add spot"}</button>
  </form>;
}

export function DeleteSpotForm({ spotId }: { spotId: string }) {
  const [state, action, pending] = useActionState(deleteSpot, initialSpotActionState);
  return <form action={action} className="flex flex-wrap items-center gap-3">
    <input type="hidden" name="spotId" value={spotId} />
    <button type="submit" disabled={pending} onClick={(event) => {
      if (!window.confirm("Delete this famous spot? This action cannot be undone.")) event.preventDefault();
    }} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold text-accent hover:bg-bg-alt disabled:opacity-60">{pending ? "Deleting…" : "Delete spot"}</button>
    {(state.error || state.success) && <p role={state.error ? "alert" : "status"} className={`text-sm ${state.error ? "text-accent" : "text-text-muted"}`}>{state.error ?? state.success}</p>}
  </form>;
}

export function SpotsSectionToggle({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState(saveSpotsSection, initialSpotActionState);
  return <form action={action} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
    <label className="flex min-h-11 flex-1 items-center gap-3 text-sm font-semibold"><input type="checkbox" name="enabled" value="true" defaultChecked={enabled} className="size-4 accent-accent" />Show famous spots on the homepage</label>
    <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:opacity-60">{pending ? "Saving…" : "Save section setting"}</button>
    {(state.error || state.success) && <p role={state.error ? "alert" : "status"} className={`basis-full text-sm ${state.error ? "text-accent" : "text-text-muted"}`}>{state.error ?? state.success}</p>}
  </form>;
}
