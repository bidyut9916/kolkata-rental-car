"use client";

import { useActionState } from "react";
import { initialContactContentActionState, saveContactContent } from "@/app/admin/content/contact/actions";

export type ContactContentFormData = {
  callNumber: string;
  whatsappNumber: string;
  ctaHeading: string;
  ctaParagraph: string;
  callLabel: string;
  whatsappLabel: string;
  bookLabel: string;
  bookHref: string;
  footerDescription: string;
  facebookUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
};

const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";
const labelClass = "block text-sm font-medium";

export function ContactContentForm({ content }: { content: ContactContentFormData }) {
  const [state, action, pending] = useActionState(saveContactContent, initialContactContentActionState);
  return <form action={action} className="space-y-6">
    <section aria-labelledby="contact-details-heading" className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <div><h2 id="contact-details-heading" className="text-xl font-bold">Contact details</h2><p className="mt-1 text-sm text-text-muted">These numbers are used by the final call and WhatsApp buttons and the footer.</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>CEO call number<input className={inputClass} name="callNumber" type="tel" maxLength={40} defaultValue={content.callNumber} placeholder="+91 98765 43210" /></label>
        <label className={labelClass}>CEO WhatsApp number<input className={inputClass} name="whatsappNumber" type="tel" maxLength={40} defaultValue={content.whatsappNumber} placeholder="+91 98765 43210" /></label>
      </div>
    </section>

    <section aria-labelledby="final-cta-heading" className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <div><h2 id="final-cta-heading" className="text-xl font-bold">Final call to action</h2><p className="mt-1 text-sm text-text-muted">Set the closing message and button labels shown above the footer.</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>CTA heading *<input className={inputClass} name="ctaHeading" required minLength={2} maxLength={100} defaultValue={content.ctaHeading} /></label>
        <label className={`${labelClass} sm:col-span-2`}>CTA paragraph *<textarea className={`${inputClass} min-h-24 py-3`} name="ctaParagraph" required minLength={5} maxLength={300} rows={3} defaultValue={content.ctaParagraph} /></label>
        <label className={labelClass}>Call button label *<input className={inputClass} name="callLabel" required minLength={2} maxLength={50} defaultValue={content.callLabel} /></label>
        <label className={labelClass}>WhatsApp button label *<input className={inputClass} name="whatsappLabel" required minLength={2} maxLength={50} defaultValue={content.whatsappLabel} /></label>
        <label className={labelClass}>Book button label *<input className={inputClass} name="bookLabel" required minLength={2} maxLength={50} defaultValue={content.bookLabel} /></label>
        <label className={labelClass}>Book button link *<input className={inputClass} name="bookHref" required maxLength={300} defaultValue={content.bookHref} placeholder="/book or /#cars" /><span className="mt-1 block text-xs font-normal text-text-muted">Use an internal website path.</span></label>
      </div>
    </section>

    <section aria-labelledby="footer-content-heading" className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <div><h2 id="footer-content-heading" className="text-xl font-bold">Footer content</h2><p className="mt-1 text-sm text-text-muted">Set the brand description and optional HTTPS social profile links.</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={`${labelClass} sm:col-span-2`}>Footer description *<textarea className={`${inputClass} min-h-20 py-3`} name="footerDescription" required minLength={5} maxLength={300} rows={3} defaultValue={content.footerDescription} /></label>
        <label className={labelClass}>Facebook URL<input className={inputClass} name="facebookUrl" type="url" maxLength={2000} defaultValue={content.facebookUrl} placeholder="https://facebook.com/..." /></label>
        <label className={labelClass}>Instagram URL<input className={inputClass} name="instagramUrl" type="url" maxLength={2000} defaultValue={content.instagramUrl} placeholder="https://instagram.com/..." /></label>
        <label className={labelClass}>YouTube URL<input className={inputClass} name="youtubeUrl" type="url" maxLength={2000} defaultValue={content.youtubeUrl} placeholder="https://youtube.com/..." /></label>
      </div>
    </section>

    {state.error && <p role="alert" className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-medium text-accent">{state.error}</p>}
    {state.success && <p role="status" className="rounded-xl border border-border bg-bg-alt p-3 text-sm font-medium">{state.success}</p>}
    <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:cursor-wait disabled:opacity-60">{pending ? "Saving content…" : "Save contact and footer content"}</button>
  </form>;
}
