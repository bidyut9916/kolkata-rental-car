"use client";

import Image from "next/image";
import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { initialReviewActionState, saveReview } from "@/app/admin/content/reviews/actions";
import { uploadAdminMedia } from "@/lib/uploads/blob-client";

export type ReviewFormData = {
  id?: string;
  name?: string;
  avatarUrl?: string | null;
  rating?: number;
  text?: string;
  reviewDate?: number;
  rentedCar?: string | null;
  googleUrl?: string | null;
  screenshotUrl?: string | null;
  sortOrder?: number;
  isEnabled?: boolean | null;
};

const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";
const labelClass = "block text-sm font-medium";

export function ReviewForm({ review }: { review?: ReviewFormData }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const [state, dispatch] = useActionState(saveReview, initialReviewActionState);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError("");
    if (!formRef.current) return;
    setUploading(true);
    try {
      const formData = new FormData(formRef.current);
      if (avatarFile) formData.set("avatarUrl", (await uploadAdminMedia(avatarFile, "reviews")).url);
      if (screenshotFile) formData.set("screenshotUrl", (await uploadAdminMedia(screenshotFile, "reviews")).url);
      startTransition(() => dispatch(formData));
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The review image could not be uploaded. Try again.");
    } finally {
      setUploading(false);
    }
  }

  const busy = uploading || pending;
  const reviewDate = review?.reviewDate == null ? "" : new Date(review.reviewDate).toISOString().slice(0, 10);

  return <form ref={formRef} onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-5">
    <input type="hidden" name="reviewId" value={review?.id ?? ""} />
    <header><h3 className="text-lg font-bold">{review ? `Edit review: ${review.name}` : "Add a review"}</h3><p className="mt-1 text-sm text-text-muted">Only enabled reviews appear on the homepage.</p></header>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={labelClass}>Reviewer name *<input className={inputClass} name="name" required minLength={2} maxLength={120} defaultValue={review?.name ?? ""} /></label>
      <label className={labelClass}>Rating (0 to 5) *<input className={inputClass} name="rating" type="number" inputMode="decimal" min="0" max="5" step="0.1" required defaultValue={review?.rating ?? 5} /></label>
      <label className={labelClass}>Review date *<input className={inputClass} name="reviewDate" type="date" required defaultValue={reviewDate} /></label>
      <label className={labelClass}>Rented car<input className={inputClass} name="rentedCar" maxLength={120} defaultValue={review?.rentedCar ?? ""} /></label>
      <label className={labelClass}>Google review link<input className={inputClass} name="googleUrl" type="url" maxLength={2000} defaultValue={review?.googleUrl ?? ""} placeholder="https://..." /></label>
      <label className={labelClass}>Display order *<input className={inputClass} name="sortOrder" type="number" min="0" max="100000" step="1" required defaultValue={review?.sortOrder ?? 0} /></label>
      <label className={`${labelClass} sm:col-span-2`}>Review text *<textarea className={`${inputClass} min-h-28 py-3`} name="text" required minLength={5} maxLength={3000} rows={4} defaultValue={review?.text ?? ""} /></label>
      <label className={labelClass}>Profile image URL<input className={inputClass} name="avatarUrl" type="url" maxLength={2000} defaultValue={review?.avatarUrl ?? ""} placeholder="Optional HTTPS image URL" /></label>
      <label className={labelClass}>Screenshot URL<input className={inputClass} name="screenshotUrl" type="url" maxLength={2000} defaultValue={review?.screenshotUrl ?? ""} placeholder="Optional HTTPS image URL" /></label>
      <label className={labelClass}>Upload profile image<input className={`${inputClass} py-2`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setAvatarFile(event.currentTarget.files?.[0] ?? null)} /><span className="mt-1 block text-xs font-normal text-text-muted">{avatarFile?.name ?? "Optional; uploads to public website media."}</span></label>
      <label className={labelClass}>Upload review screenshot<input className={`${inputClass} py-2`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setScreenshotFile(event.currentTarget.files?.[0] ?? null)} /><span className="mt-1 block text-xs font-normal text-text-muted">{screenshotFile?.name ?? "Optional; uploads to public website media."}</span></label>
      {(review?.avatarUrl || review?.screenshotUrl) && <div className="flex flex-wrap gap-3 sm:col-span-2">
        {review.avatarUrl && <Image src={review.avatarUrl} alt={`${review.name} profile image`} width={80} height={80} className="size-20 rounded-full border border-border object-cover" unoptimized />}
        {review.screenshotUrl && <Image src={review.screenshotUrl} alt={`${review.name} review screenshot`} width={160} height={96} className="h-24 w-40 rounded-lg border border-border object-cover" unoptimized />}
      </div>}
      <label className={labelClass}>Visibility<select className={inputClass} name="enabled" defaultValue={String(review?.isEnabled ?? true)}><option value="true">Enabled on homepage</option><option value="false">Hidden</option></select></label>
    </div>
    {(uploadError || state.error) && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">{uploadError || state.error}</p>}
    {state.success && <p role="status" className="text-sm font-medium text-text-muted">{state.success}</p>}
    <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60">{uploading ? "Uploading images…" : pending ? "Saving review…" : review ? "Save review" : "Add review"}</button>
  </form>;
}
