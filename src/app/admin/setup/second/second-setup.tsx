"use client";

import { useActionState, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { verifyFirstTotp } from "../complete/actions";
import type { TotpSetupState } from "../complete/actions";
import { createSecondAdmin } from "./actions";

const initialState: TotpSetupState = {};

function StatusMessage({ state }: { state: TotpSetupState }) {
  if (!state.error && !state.verified) return null;
  return (
    <p aria-live="polite" className={`mt-4 rounded-md border p-3 text-sm ${state.error ? "border-accent text-accent" : "border-border bg-bg-alt text-text"}`}>
      {state.error ?? "Developer authenticator verified. Save and confirm the recovery codes next."}
    </p>
  );
}

function VerifyCodeForm() {
  const [state, action, pending] = useActionState(verifyFirstTotp, initialState);
  const router = useRouter();
  useEffect(() => {
    if (state.verified) router.refresh();
  }, [router, state.verified]);

  return (
    <form action={action} className="mt-6 space-y-4">
      <label className="block space-y-2 text-sm font-medium" htmlFor="developer-totp-code">
        6-digit authenticator code
        <input autoComplete="one-time-code" className="w-full rounded-md border border-border bg-bg px-3 py-3 text-center font-mono text-xl tracking-[0.35em]" id="developer-totp-code" inputMode="numeric" maxLength={6} minLength={6} name="code" pattern="[0-9]{6}" required />
      </label>
      <button className="w-full rounded-md bg-btn px-4 py-3 font-semibold text-btn-text disabled:opacity-60" disabled={pending} type="submit">
        {pending ? "Verifying…" : "Verify developer authenticator"}
      </button>
      <StatusMessage state={state} />
    </form>
  );
}

function CredentialsForm({ action, pending, existingEnrollment }: {
  action: (formData: FormData) => void;
  pending: boolean;
  existingEnrollment: boolean;
}) {
  return (
    <form action={action} className="mt-6 space-y-4">
      <p className="text-sm leading-6 text-text-muted">
        {existingEnrollment
          ? "Enrollment was already started. Enter the setup token and developer credentials to resume verification; the QR code will not be shown again."
          : "Use the deployment SETUP_TOKEN to create the developer account. The password and authenticator are separate from the owner account."}
      </p>
      <label className="block space-y-2 text-sm font-medium" htmlFor="developer-setup-token">
        Setup token
        <input autoComplete="off" className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal" id="developer-setup-token" maxLength={512} name="token" required type="password" />
      </label>
      <label className="block space-y-2 text-sm font-medium" htmlFor="developer-name">
        Developer name
        <input className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal" id="developer-name" maxLength={100} minLength={2} name="name" required />
      </label>
      <label className="block space-y-2 text-sm font-medium" htmlFor="developer-email">
        Developer email
        <input autoComplete="username" className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal" id="developer-email" maxLength={254} name="email" required type="email" />
      </label>
      <label className="block space-y-2 text-sm font-medium" htmlFor="developer-password">
        Developer password
        <input autoComplete="new-password" className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal" id="developer-password" maxLength={128} minLength={12} name="password" required type="password" />
        <span className="block font-normal text-text-muted">At least 12 characters, including uppercase, lowercase, and a number.</span>
      </label>
      <label className="block space-y-2 text-sm font-medium" htmlFor="developer-password-confirm">
        Confirm password
        <input autoComplete="new-password" className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal" id="developer-password-confirm" maxLength={128} minLength={12} name="confirmPassword" required type="password" />
      </label>
      <button className="w-full rounded-md bg-btn px-4 py-3 font-semibold text-btn-text disabled:opacity-60" disabled={pending} type="submit">
        {pending ? "Starting setup…" : existingEnrollment ? "Resume developer setup" : "Create developer account"}
      </button>
    </form>
  );
}

export function SecondAdminSetup({ enrollmentStarted }: { enrollmentStarted: boolean }) {
  const [state, action, pending] = useActionState(createSecondAdmin, initialState);
  const [qrDataUrl, setQrDataUrl] = useState<string>();

  useEffect(() => {
    if (!state.totpUri) return;
    let cancelled = false;
    void QRCode.toDataURL(state.totpUri, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 240,
      color: { dark: "#121212", light: "#ffffff" },
    }).then((dataUrl) => {
      if (!cancelled) setQrDataUrl(dataUrl);
    });
    return () => { cancelled = true; };
  }, [state.totpUri]);

  if (state.totpUri && state.secret) {
    return (
      <div className="mt-6 space-y-5">
        <p className="text-sm leading-6 text-text-muted">Scan with the developer’s authenticator app. This QR code and manual key are displayed once.</p>
        {qrDataUrl ? (
          <Image alt="One-time QR code for developer authenticator setup" className="mx-auto h-60 w-60 rounded-md border border-border p-2" height={240} src={qrDataUrl} unoptimized width={240} />
        ) : (
          <div aria-live="polite" className="mx-auto flex h-60 w-60 items-center justify-center rounded-md border border-border text-sm text-text-muted">Preparing QR code…</div>
        )}
        <div className="rounded-md bg-bg-alt p-4">
          <p className="text-sm font-medium">Manual setup key</p>
          <code className="mt-2 block break-all font-mono text-sm">{state.secret}</code>
        </div>
        <VerifyCodeForm />
      </div>
    );
  }

  if (state.pending) return <VerifyCodeForm />;

  return (
    <>
      <CredentialsForm action={action} pending={pending} existingEnrollment={enrollmentStarted} />
      <StatusMessage state={state} />
    </>
  );
}
