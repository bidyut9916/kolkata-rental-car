"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { updateCar, initialCarFormState } from "@/app/admin/cars/actions";
import { uploadAdminMedia } from "@/lib/uploads/blob-client";

type EditableCar = {
  id: string; name: string; brand: string; model: string; mainImageUrl: string; dailyRate: number;
  mileageKmpl: number | null; fuelType: string; transmission: string; seats: number; ac: boolean; bodyType: string;
  description: string; features: string[]; registrationNo: string; displayOrder: number; isActive: boolean;
  isArchived: boolean; images: { url: string }[];
};

const fieldClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";
const labelClass = "block text-sm font-medium";

export function CarEditForm({ car }: { car: EditableCar }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [mainImage, setMainImage] = useState<File | null>(null);
  const [additionalImages, setAdditionalImages] = useState<File[]>([]);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const [state, dispatch] = useActionState(updateCar, initialCarFormState);
  const busy = uploading || pending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError("");
    if (!formRef.current) return;
    const formData = new FormData(formRef.current);
    const selectedImageCount = formData.getAll("additionalImageUrl").length;
    if (selectedImageCount + additionalImages.length > 10) {
      setUploadError("Keep no more than 10 additional images, including new uploads.");
      return;
    }

    setUploading(true);
    try {
      if (mainImage) {
        const uploadedMain = await uploadAdminMedia(mainImage, "cars");
        formData.set("mainImageUrl", uploadedMain.url);
      }
      const uploadedAdditional = await Promise.all(additionalImages.map((file) => uploadAdminMedia(file, "cars")));
      for (const image of uploadedAdditional) formData.append("additionalImageUrl", image.url);
      startTransition(() => dispatch(formData));
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The images could not be uploaded. Try again.");
    } finally {
      setUploading(false);
    }
  }

  return <form ref={formRef} onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-border bg-bg p-4 sm:p-6">
    <input type="hidden" name="carId" value={car.id} />
    <input type="hidden" name="mainImageUrl" value={car.mainImageUrl} />
    {(uploadError || state.error) && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">{uploadError || state.error}</p>}
    <section className="space-y-4" aria-labelledby="car-edit-details-heading">
      <h2 id="car-edit-details-heading" className="text-lg font-semibold">Car details</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>Car name *<input className={fieldClass} name="name" required minLength={2} maxLength={80} defaultValue={car.name} /></label>
        <label className={labelClass}>Brand *<input className={fieldClass} name="brand" required maxLength={50} defaultValue={car.brand} /></label>
        <label className={labelClass}>Model *<input className={fieldClass} name="model" required maxLength={50} defaultValue={car.model} /></label>
        <label className={labelClass}>Registration number<input className={fieldClass} name="registrationNo" maxLength={20} defaultValue={car.registrationNo} /></label>
        <label className={labelClass}>Daily rate (₹) *<input className={fieldClass} name="dailyRate" type="number" inputMode="numeric" min={1} max={10000000} step={1} required defaultValue={car.dailyRate} /></label>
        <label className={labelClass}>Mileage (km/l)<span className="font-normal text-text-muted"> — optional</span><input className={fieldClass} name="mileageKmpl" type="number" inputMode="decimal" min={0.1} max={200} step="any" defaultValue={car.mileageKmpl ?? ""} /></label>
        <label className={labelClass}>Fuel type *<select className={fieldClass} name="fuelType" defaultValue={car.fuelType} required><option>Petrol</option><option>Diesel</option><option>CNG</option><option>Electric</option></select></label>
        <label className={labelClass}>Transmission *<select className={fieldClass} name="transmission" defaultValue={car.transmission} required><option>Manual</option><option>Automatic</option></select></label>
        <label className={labelClass}>Seats *<input className={fieldClass} name="seats" type="number" inputMode="numeric" min={1} max={12} step={1} required defaultValue={car.seats} /></label>
        <label className={labelClass}>Body type badge *<input className={fieldClass} name="bodyType" required maxLength={40} defaultValue={car.bodyType} /></label>
        <label className={labelClass}>Air conditioning *<select className={fieldClass} name="ac" defaultValue={String(car.ac)} required><option value="true">AC</option><option value="false">Non-AC</option></select></label>
        <label className={labelClass}>Status *<select className={fieldClass} name="isActive" defaultValue={String(car.isActive)} disabled={car.isArchived} required><option value="true">Active</option><option value="false">Inactive</option></select>{car.isArchived && <input type="hidden" name="isActive" value={String(car.isActive)} />}{car.isArchived && <span className="mt-1 block text-xs font-normal text-text-muted">Archived cars cannot be reactivated here.</span>}</label>
        <label className={labelClass}>Display order<input className={fieldClass} name="displayOrder" type="number" inputMode="numeric" min={0} max={100000} step={1} defaultValue={car.displayOrder} /></label>
      </div>
      <label className={labelClass}>Description *<textarea className={`${fieldClass} min-h-28 py-3`} name="description" required maxLength={2000} defaultValue={car.description} /></label>
      <label className={labelClass}>Features<span className="font-normal text-text-muted"> — one per line or separated by commas</span><textarea className={`${fieldClass} min-h-24 py-3`} name="features" maxLength={1000} defaultValue={car.features.join("\n")} /></label>
    </section>

    <section className="space-y-4 border-t border-border pt-5" aria-labelledby="car-edit-images-heading">
      <div><h2 id="car-edit-images-heading" className="text-lg font-semibold">Car images</h2><p className="mt-1 text-sm text-text-muted">Choose a new main image to replace the current image. New uploads are compressed to WebP.</p></div>
      <div><p className="mb-2 text-sm font-medium">Current main image</p><Image src={car.mainImageUrl} alt={`${car.name} current main image`} width={320} height={180} sizes="320px" className="h-36 w-64 rounded-xl border border-border object-cover" unoptimized /></div>
      <label className={labelClass}>Replace main image<input className={`${fieldClass} py-2`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setMainImage(event.currentTarget.files?.[0] ?? null)} /><span className="mt-1 block text-xs font-normal text-text-muted">{mainImage?.name ?? "Keep the current image"}</span></label>
      {car.images.length > 0 && <fieldset className="space-y-3"><legend className="text-sm font-medium">Additional images <span className="font-normal text-text-muted">(uncheck to remove)</span></legend><div className="grid gap-3 sm:grid-cols-2">{car.images.map((image, index) => <label key={image.url} className="flex min-h-20 items-center gap-3 rounded-xl border border-border p-2"><input type="checkbox" name="additionalImageUrl" value={image.url} defaultChecked className="size-5 accent-accent" /><Image src={image.url} alt={`${car.name} additional image ${index + 1}`} width={96} height={64} sizes="96px" className="h-16 w-24 rounded-lg object-cover" unoptimized /><span className="text-sm">Image {index + 1}</span></label>)}</div></fieldset>}
      <label className={labelClass}>Add images<span className="font-normal text-text-muted"> — up to 10 additional images total</span><input className={`${fieldClass} py-2`} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => setAdditionalImages(Array.from(event.currentTarget.files ?? []))} /><span className="mt-1 block text-xs font-normal text-text-muted">{additionalImages.length ? `${additionalImages.length} new image${additionalImages.length === 1 ? "" : "s"} selected` : "Optional"}</span></label>
    </section>

    <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:justify-end"><Link href="/admin/cars" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt">Cancel</Link><button type="submit" disabled={busy} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">{uploading ? "Uploading images…" : pending ? "Saving changes…" : "Save changes"}</button></div>
  </form>;
}
