"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { createLocation, initialLocationFormState, updateLocation } from "@/app/admin/locations/actions";
import { uploadAdminMedia } from "@/lib/uploads/blob-client";

type LocationData = {
  id: string; name: string; address: string; lat: number | null; lng: number | null;
  mapsUrl: string | null; charge: number; isFree: boolean; imageUrl: string | null; isActive: boolean;
};

const fieldClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";
const labelClass = "block text-sm font-medium";

export function LocationForm({ location }: { location?: LocationData }) {
  const formRef = useRef<HTMLFormElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const [state, dispatch] = useActionState(location ? updateLocation : createLocation, initialLocationFormState);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError("");
    if (!formRef.current) return;
    setUploading(true);
    try {
      const formData = new FormData(formRef.current);
      if (imageFile) {
        const uploaded = await uploadAdminMedia(imageFile, "locations");
        formData.set("imageUrl", uploaded.url);
      }
      startTransition(() => dispatch(formData));
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The image could not be uploaded. Try again.");
    } finally {
      setUploading(false);
    }
  }

  const imageUrl = location?.imageUrl;
  const busy = uploading || pending;

  return <form ref={formRef} onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-border bg-bg p-4 sm:p-6">
    {location && <input type="hidden" name="locationId" value={location.id} />}
    <input type="hidden" name="imageUrl" value={location?.imageUrl ?? ""} />
    {(uploadError || state.error) && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">{uploadError || state.error}</p>}
    <section className="space-y-4" aria-labelledby="location-details-heading">
      <h2 id="location-details-heading" className="text-lg font-semibold">Location details</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>Location name *<input className={fieldClass} name="name" required minLength={2} maxLength={100} defaultValue={location?.name ?? ""} placeholder="e.g. Howrah Station" /></label>
        <label className={labelClass}>Pickup charge (₹) *<input className={fieldClass} name="charge" type="number" inputMode="numeric" min={0} max={10000000} step={1} required defaultValue={location?.charge ?? 0} /></label>
        <label className={`${labelClass} sm:col-span-2`}>Full address *<textarea className={`${fieldClass} min-h-24 py-3`} name="address" required minLength={5} maxLength={500} defaultValue={location?.address ?? ""} /></label>
      </div>
      <label className={labelClass}>Pickup is free?<select className={fieldClass} name="isFree" defaultValue={String(location?.isFree ?? false)}><option value="false">No — charge the amount above</option><option value="true">Yes — free pickup</option></select><span className="mt-1 block text-xs font-normal text-text-muted">When set to free, the saved charge is always ₹0.</span></label>
    </section>
    <section className="space-y-4 border-t border-border pt-5" aria-labelledby="location-map-heading">
      <h2 id="location-map-heading" className="text-lg font-semibold">Map details <span className="text-sm font-normal text-text-muted">(optional)</span></h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>Latitude<input className={fieldClass} name="lat" type="number" inputMode="decimal" min={-90} max={90} step="any" defaultValue={location?.lat ?? ""} /></label>
        <label className={labelClass}>Longitude<input className={fieldClass} name="lng" type="number" inputMode="decimal" min={-180} max={180} step="any" defaultValue={location?.lng ?? ""} /></label>
        <label className={`${labelClass} sm:col-span-2`}>Google Maps link<input className={fieldClass} name="mapsUrl" type="url" maxLength={2000} defaultValue={location?.mapsUrl ?? ""} placeholder="https://maps.google.com/..." /></label>
      </div>
    </section>
    <section className="space-y-3 border-t border-border pt-5" aria-labelledby="location-image-heading">
      <h2 id="location-image-heading" className="text-lg font-semibold">Location image <span className="text-sm font-normal text-text-muted">(optional)</span></h2>
      {imageUrl && <Image src={imageUrl} alt={`${location?.name ?? "Pickup location"} image preview`} width={320} height={180} className="h-36 w-64 rounded-xl border border-border object-cover" unoptimized />}
      <label className={labelClass}>{location?.imageUrl ? "Replace image" : "Upload image"}<input ref={imageRef} className={`${fieldClass} py-2`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImageFile(event.currentTarget.files?.[0] ?? null)} /><span className="mt-1 block text-xs font-normal text-text-muted">{imageFile?.name ?? "JPG, PNG or WebP; compressed before upload."}</span></label>
    </section>
    <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:justify-end">
      <Link href="/admin/locations" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt">Cancel</Link>
      <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">{uploading ? "Uploading image…" : pending ? "Saving location…" : location ? "Save changes" : "Save location"}</button>
    </div>
  </form>;
}
