"use client";

import { useEffect, useState, useActionState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { beginTotpSetup, verifyFirstTotp } from "./actions";
import type { TotpSetupState } from "./actions";

const initialState: TotpSetupState = {};

function StatusMessage({ state }: { state: TotpSetupState }) {
  if (!state.error && !state.verified) return null;
  return (
    <p aria-live="polite" className={`mt-4 rounded-md border p-3 text-sm ${state.error ? "border-accent text-accent" : "border-border bg-bg-alt text-text"}`}>
      {state.error ?? "Authenticator verified. Continue by saving and confirming your recovery codes."}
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
      <label className="block space-y-2 text-sm font-medium" htmlFor="totp-code">
        6-digit authenticator code
        <input
          autoComplete="one-time-code"
          className="w-full rounded-md border border-border bg-bg px-3 py-3 text-center font-mono text-xl tracking-[0.35em]"
          id="totp-code"
          inputMode="numeric"
          maxLength={6}
          minLength={6}
          name="code"
          pattern="[0-9]{6}"
          required
        />
      </label>
      <button className="w-full rounded-md bg-btn px-4 py-3 font-semibold text-btn-text disabled:opacity-60" disabled={pending} type="submit">
        {pending ? "Verifying…" : "Verify authenticator"}
      </button>
      <StatusMessage state={state} />
    </form>
  );
}

export function TotpSetup({ enrollmentStarted }: { enrollmentStarted: boolean }) {
  const [state, action, pending] = useActionState(beginTotpSetup, initialState);
  const [qrDataUrl, setQrDataUrl] = useState<string>();
  const [qrError, setQrError] = useState(false);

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
    }).catch(() => {
      if (!cancelled) setQrError(true);
    });
    return () => { cancelled = true; };
  }, [state.totpUri]);

  if (state.verified) return <StatusMessage state={state} />;

  if (state.totpUri && state.secret) {
    return (
      <div className="mt-6 space-y-5">
        <div>
          <h2 className="font-semibold">Scan this QR code</h2>
          <p className="mt-1 text-sm text-text-muted">In Google Authenticator, add an account by scanning this code. Keep this page open until you verify it.</p>
        </div>
        {qrDataUrl ? (
          <Image alt="One-time QR code for the owner authenticator setup" className="mx-auto h-60 w-60 rounded-md border border-border p-2" height={240} src={qrDataUrl} unoptimized width={240} />
        ) : (
          <div aria-live="polite" className="mx-auto flex h-60 w-60 items-center justify-center rounded-md border border-border text-sm text-text-muted">
            {qrError ? "QR code could not be generated. Use the manual key below." : "Preparing QR code…"}
          </div>
        )}
        <div className="rounded-md bg-bg-alt p-4">
          <p className="text-sm font-medium">Manual setup key</p>
          <code className="mt-2 block break-all font-mono text-sm" data-testid="totp-secret">{state.secret}</code>
        </div>
        <VerifyCodeForm />
      </div>
    );
  }

  if (state.pending || enrollmentStarted) {
    return (
      <div className="mt-6">
        <p className="text-sm leading-6 text-text-muted">Enrollment has already started. The QR code and manual key cannot be displayed again. If you scanned it, sign in below and enter the current code; otherwise the authenticator must be reset by an administrator.</p>
        <VerifyCodeForm />
      </div>
    );
  }

  return (
    <form action={action} className="mt-6 space-y-4">
      <p className="text-sm leading-6 text-text-muted">Confirm the owner credentials to start TOTP enrollment. The QR code and manual key are shown once and are not sent to an external service.</p>
      <label className="block space-y-2 text-sm font-medium" htmlFor="enroll-email">
        Owner email
        <input autoComplete="username" className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal" id="enroll-email" maxLength={254} name="email" required type="email" />
      </label>
      <label className="block space-y-2 text-sm font-medium" htmlFor="enroll-password">
        Owner password
        <input autoComplete="current-password" className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal" id="enroll-password" maxLength={128} name="password" required type="password" />
      </label>
      <button className="w-full rounded-md bg-btn px-4 py-3 font-semibold text-btn-text disabled:opacity-60" disabled={pending} type="submit">
        {pending ? "Starting setup…" : "Show authenticator QR code"}
      </button>
      <StatusMessage state={state} />
    </form>
  );
}
