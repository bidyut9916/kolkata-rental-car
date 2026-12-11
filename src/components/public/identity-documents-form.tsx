"use client";

import { useState } from "react";
import { ArrowLeft, Check, Upload } from "lucide-react";
import { uploadPrivateCustomerDocument } from "@/lib/uploads/customer-document-client";
import type { CustomerDocumentType, VerifiedCustomerDocument } from "@/lib/uploads/customer-document-policy";

const requiredDocuments: { type: Exclude<CustomerDocumentType, "selfie">; label: string }[] = [
  { type: "aadhaar_front", label: "Aadhaar front" },
  { type: "aadhaar_back", label: "Aadhaar back" },
  { type: "licence_front", label: "Driving licence front" },
  { type: "licence_back", label: "Driving licence back" },
];
const acceptedTypes = "image/jpeg,image/png,image/webp,application/pdf";
const fieldClass = "block min-h-11 w-full cursor-pointer rounded-xl border border-border bg-bg px-3 py-2 text-sm file:mr-3 file:min-h-8 file:rounded-lg file:border-0 file:bg-bg-alt file:px-3 file:font-semibold file:text-text";

type UploadState = Partial<Record<Exclude<CustomerDocumentType, "selfie">, "uploading" | "uploaded" | "error">>;
type Props = {
  uploaded: Partial<Record<Exclude<CustomerDocumentType, "selfie">, VerifiedCustomerDocument>>;
  onUploadStarted: (type: Exclude<CustomerDocumentType, "selfie">) => void;
  onUploaded: (document: VerifiedCustomerDocument) => void;
  onBack: () => void;
  onContinue: () => void;
};

export function IdentityDocumentsForm({ uploaded, onUploadStarted, onUploaded, onBack, onContinue }: Props) {
  const [uploadStates, setUploadStates] = useState<UploadState>({});
  const [errors, setErrors] = useState<Partial<Record<Exclude<CustomerDocumentType, "selfie">, string>>>({});
  const complete = requiredDocuments.every(({ type }) => Boolean(uploaded[type]));

  async function uploadDocument(type: Exclude<CustomerDocumentType, "selfie">, file: File) {
    onUploadStarted(type);
    setErrors((current) => ({ ...current, [type]: undefined }));
    setUploadStates((current) => ({ ...current, [type]: "uploading" }));

    try {
      const verified = await uploadPrivateCustomerDocument(type, file);
      onUploaded(verified);
      setUploadStates((current) => ({ ...current, [type]: "uploaded" }));
    } catch (error) {
      setErrors((current) => ({
        ...current,
        [type]: error instanceof Error ? error.message : "Unable to upload this document.",
      }));
      setUploadStates((current) => ({ ...current, [type]: "error" }));
    }
  }

  return (
    <section className="mt-5 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6" aria-labelledby="identity-documents-title">
      <p className="text-sm font-semibold text-accent">Step 3 · Identity verification</p>
      <h2 id="identity-documents-title" className="mt-1 text-xl font-bold">Upload your Aadhaar and driving licence</h2>
      <p className="mt-1 text-sm leading-6 text-text-muted">Provide the front and back of each document. JPG, PNG, WebP, and PDF files up to 5 MB are accepted.</p>
      <p className="mt-4 rounded-xl border border-border bg-bg-alt px-3 py-3 text-sm leading-6 text-text-muted">Your documents go to private storage and are not published. We verify each upload before continuing.</p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {requiredDocuments.map(({ type, label }) => {
          const status = uploadStates[type];
          const document = uploaded[type];
          const errorId = `document-${type}-error`;
          return (
            <div key={type} className="min-w-0 rounded-xl border border-border p-4">
              <label htmlFor={`document-${type}`} className="mb-2 block text-sm font-semibold">{label}</label>
              <input
                id={`document-${type}`}
                type="file"
                accept={acceptedTypes}
                disabled={status === "uploading"}
                aria-invalid={Boolean(errors[type])}
                aria-describedby={errors[type] ? errorId : `${type}-status`}
                className={fieldClass}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadDocument(type, file);
                  event.target.value = "";
                }}
              />
              <p id={`${type}-status`} role="status" aria-live="polite" className="mt-2 flex min-h-5 items-center gap-1.5 text-xs text-text-muted">
                {status === "uploading" ? "Uploading and verifying…" : document ? <><Check size={14} aria-hidden="true" className="text-accent" /> Uploaded and verified · {(document.sizeBytes / 1024).toFixed(0)} KB</> : "No document uploaded"}
              </p>
              {errors[type] && <p id={errorId} role="alert" className="mt-1 text-sm text-accent">{errors[type]}</p>}
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <button type="button" onClick={onBack} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt"><ArrowLeft size={16} aria-hidden="true" /> Back to details</button>
        <button type="button" onClick={onContinue} disabled={!complete || Object.values(uploadStates).some((status) => status === "uploading")} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-btn-text hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
          <Upload size={16} aria-hidden="true" /> Continue to selfie
        </button>
      </div>
    </section>
  );
}
