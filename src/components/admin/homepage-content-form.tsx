"use client";

import Image from "next/image";
import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { initialHomepageContentActionState, saveHomepageContent } from "@/app/admin/content/homepage/actions";
import { uploadAdminMedia } from "@/lib/uploads/blob-client";

export type HomepageContentFormData = {
  heroImageUrl: string;
  heroHeading: string;
  heroParagraph: string;
  howHeading: string;
  howParagraph: string;
  steps: Array<{ title: string; description: string }>;
};

const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";
const labelClass = "block text-sm font-medium";

export function HomepageContentForm({ content }: { content: HomepageContentFormData }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const [state, dispatch] = useActionState(saveHomepageContent, initialHomepageContentActionState);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError("");
    if (!formRef.current) return;
    setUploading(true);
    try {
      const formData = new FormData(formRef.current);
      if (imageFile) formData.set("heroImageUrl", (await uploadAdminMedia(imageFile, "hero")).url);
      startTransition(() => dispatch(formData));
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The hero image could not be uploaded. Try again.");
    } finally {
      setUploading(false);
    }
  }

  const busy = uploading || pending;
  return <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
    <section aria-labelledby="hero-content-heading" className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <div><h2 id="hero-content-heading" className="text-xl font-bold">Hero</h2><p className="mt-1 text-sm text-text-muted">The image keeps its natural 16:9 layout. On wide screens, the heading sits opposite the booking widget.</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={`${labelClass} sm:col-span-2`}>Hero heading *<input className={inputClass} name="heroHeading" required minLength={2} maxLength={100} defaultValue={content.heroHeading} /></label>
        <label className={`${labelClass} sm:col-span-2`}>Hero paragraph *<textarea className={`${inputClass} min-h-24 py-3`} name="heroParagraph" required minLength={5} maxLength={300} rows={3} defaultValue={content.heroParagraph} /></label>
        <label className={labelClass}>Hero image URL *<input className={inputClass} name="heroImageUrl" required type="text" maxLength={2000} defaultValue={content.heroImageUrl} /><span className="mt-1 block text-xs font-normal text-text-muted">Use an HTTPS URL or a local path starting with /.</span></label>
        <label className={labelClass}>Upload a replacement<input className={`${inputClass} py-2`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImageFile(event.currentTarget.files?.[0] ?? null)} /><span className="mt-1 block text-xs font-normal text-text-muted">{imageFile?.name ?? "JPG, PNG or WebP; compressed before upload."}</span></label>
        <div className="relative aspect-video overflow-hidden rounded-xl border border-border bg-bg-alt sm:col-span-2"><Image src={content.heroImageUrl} alt="Current hero image preview" fill sizes="(max-width: 639px) 100vw, 800px" className="object-cover" unoptimized /></div>
      </div>
    </section>

    <section aria-labelledby="how-it-works-heading" className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <div><h2 id="how-it-works-heading" className="text-xl font-bold">How it works</h2><p className="mt-1 text-sm text-text-muted">Edit the section heading, intro, and four numbered steps.</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>Section heading *<input className={inputClass} name="howHeading" required minLength={2} maxLength={100} defaultValue={content.howHeading} /></label>
        <label className={`${labelClass} sm:col-span-2`}>Intro paragraph *<textarea className={`${inputClass} min-h-20 py-3`} name="howParagraph" required minLength={5} maxLength={300} rows={3} defaultValue={content.howParagraph} /></label>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {content.steps.map((step, index) => <fieldset key={index} className="space-y-3 rounded-xl border border-border p-4">
          <legend className="px-1 text-sm font-bold">Step {index + 1}</legend>
          <label className={labelClass}>Title *<input className={inputClass} name={`step${index + 1}Title`} required minLength={2} maxLength={80} defaultValue={step.title} /></label>
          <label className={labelClass}>Description *<textarea className={`${inputClass} min-h-20 py-3`} name={`step${index + 1}Description`} required minLength={5} maxLength={180} rows={3} defaultValue={step.description} /></label>
        </fieldset>)}
      </div>
    </section>

    {(uploadError || state.error) && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">{uploadError || state.error}</p>}
    {state.success && <p role="status" className="rounded-xl border border-border bg-bg-alt p-3 text-sm font-medium">{state.success}</p>}
    <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60">{uploading ? "Uploading image…" : pending ? "Saving homepage content…" : "Save homepage content"}</button>
  </form>;
}
