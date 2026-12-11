"use client";

import { useState, useTransition, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { validateCustomerDetails, type CustomerDetailsField } from "@/app/book/customer-actions";

export type CustomerDetailsValues = { name: string; phone: string; whatsapp: string; email: string; sameWhatsapp: boolean };
type Props = { values: CustomerDetailsValues; onChange: (values: CustomerDetailsValues) => void; onBack: () => void; onContinue: () => void };
type FieldErrors = Partial<Record<CustomerDetailsField, string>>;

const fieldClass = "min-h-12 w-full rounded-xl border border-border bg-bg px-3 text-base text-text focus-visible:outline-accent";

export function CustomerDetailsForm({ values, onChange, onBack, onContinue }: Props) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await validateCustomerDetails(formData);
      setFieldErrors(result.fieldErrors);
      setError(result.error);
      if (result.valid) onContinue();
    });
  }

  function changePhone(value: string) {
    onChange({ ...values, phone: value, whatsapp: values.sameWhatsapp ? value : values.whatsapp });
    setFieldErrors((current) => ({ ...current, phone: undefined, whatsapp: values.sameWhatsapp ? undefined : current.whatsapp }));
    setError("");
  }

  const describedBy = (field: CustomerDetailsField) => fieldErrors[field] ? `customer-${field}-error` : undefined;

  return (
    <section className="mt-5 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6" aria-labelledby="customer-step-title">
      <p className="text-sm font-semibold text-accent">Step 2</p>
      <h2 id="customer-step-title" className="mt-1 text-xl font-bold">Your contact details</h2>
      <p className="mt-1 text-sm leading-6 text-text-muted">We’ll use these details to contact you about your booking.</p>

      {error && <p role="alert" className="mt-4 rounded-xl border border-accent bg-bg-alt px-3 py-2 text-sm text-accent">{error}</p>}

      <form className="mt-5 space-y-4" onSubmit={handleSubmit} noValidate>
        <div>
          <label htmlFor="customer-name" className="mb-1.5 block text-sm font-semibold">Full name</label>
          <input id="customer-name" name="name" type="text" autoComplete="name" required maxLength={100} value={values.name} onChange={(event) => { onChange({ ...values, name: event.target.value }); setFieldErrors((current) => ({ ...current, name: undefined })); setError(""); }} aria-invalid={Boolean(fieldErrors.name)} aria-describedby={describedBy("name")} className={fieldClass} />
          {fieldErrors.name && <p id="customer-name-error" className="mt-1 text-sm text-accent">{fieldErrors.name}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="customer-phone" className="mb-1.5 block text-sm font-semibold">Phone number</label>
            <input id="customer-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" required maxLength={20} placeholder="10-digit mobile number" value={values.phone} onChange={(event) => changePhone(event.target.value)} aria-invalid={Boolean(fieldErrors.phone)} aria-describedby={describedBy("phone")} className={fieldClass} />
            {fieldErrors.phone && <p id="customer-phone-error" className="mt-1 text-sm text-accent">{fieldErrors.phone}</p>}
          </div>
          <div>
            <label htmlFor="customer-whatsapp" className="mb-1.5 block text-sm font-semibold">WhatsApp number</label>
            <input id="customer-whatsapp" name="whatsapp" type="tel" inputMode="tel" autoComplete="tel-national" required maxLength={20} placeholder="10-digit mobile number" value={values.sameWhatsapp ? values.phone : values.whatsapp} onChange={(event) => { onChange({ ...values, whatsapp: event.target.value }); setFieldErrors((current) => ({ ...current, whatsapp: undefined })); setError(""); }} aria-invalid={Boolean(fieldErrors.whatsapp)} aria-describedby={describedBy("whatsapp")} readOnly={values.sameWhatsapp} className={`${fieldClass} read-only:bg-bg-alt`} />
            {fieldErrors.whatsapp && <p id="customer-whatsapp-error" className="mt-1 text-sm text-accent">{fieldErrors.whatsapp}</p>}
          </div>
        </div>

        <label htmlFor="whatsapp-same" className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input id="whatsapp-same" name="whatsappSameAsPhone" type="checkbox" checked={values.sameWhatsapp} onChange={(event) => {
            const checked = event.target.checked;
              onChange({ ...values, sameWhatsapp: checked, whatsapp: checked ? values.phone : values.whatsapp });
            setFieldErrors((current) => ({ ...current, whatsapp: undefined }));
            setError("");
          }} className="size-4 accent-accent" />
          WhatsApp number is the same as my phone number
        </label>

        <div>
          <label htmlFor="customer-email" className="mb-1.5 block text-sm font-semibold">Email address</label>
          <input id="customer-email" name="email" type="email" inputMode="email" autoComplete="email" required maxLength={254} value={values.email} onChange={(event) => { onChange({ ...values, email: event.target.value }); setFieldErrors((current) => ({ ...current, email: undefined })); setError(""); }} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={describedBy("email")} className={fieldClass} />
          {fieldErrors.email && <p id="customer-email-error" className="mt-1 text-sm text-accent">{fieldErrors.email}</p>}
        </div>

        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-between">
          <button type="button" onClick={onBack} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt"><ArrowLeft size={16} aria-hidden="true" /> Back to trip</button>
          <button type="submit" disabled={pending} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-btn-text hover:opacity-90 disabled:cursor-wait disabled:opacity-60">{pending ? "Checking details…" : "Continue to verification"}</button>
        </div>
      </form>
    </section>
  );
}
