"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, MailCheck } from "lucide-react";

type Props = { email: string; onBack: () => void; onVerified: () => void };

function emailLabel(email: string) {
  const [name, domain] = email.split("@");
  if (!name || !domain || name.length < 3) return email;
  return `${name.slice(0, 2)}•••@${domain}`;
}

async function responseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function responseMessage(payload: unknown, fallback: string) {
  return payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
    ? payload.error
    : fallback;
}

function retryDelay(payload: unknown, response: Response) {
  const fromBody = payload && typeof payload === "object" && "retryAfter" in payload && typeof payload.retryAfter === "number"
    ? payload.retryAfter
    : null;
  const fromHeader = Number(response.headers.get("Retry-After"));
  return Math.max(1, fromBody ?? (Number.isFinite(fromHeader) && fromHeader > 0 ? fromHeader : 60));
}

export function EmailOtpForm({ email, onBack, onVerified }: Props) {
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setTimeout(() => setResendSeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  async function sendCode() {
    setError("");
    setNotice("");
    setSending(true);
    try {
      const response = await fetch("/api/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ email }),
      });
      const payload = await responseJson(response);
      if (!response.ok) {
        if (response.status === 429) setResendSeconds(retryDelay(payload, response));
        throw new Error(responseMessage(payload, "Unable to send the verification code."));
      }
      if (payload && typeof payload === "object" && "alreadyVerified" in payload && payload.alreadyVerified === true) {
        onVerified();
        return;
      }
      const resendAfter = payload && typeof payload === "object" && "resendAfter" in payload && typeof payload.resendAfter === "number"
        ? payload.resendAfter
        : 60;
      setResendSeconds(resendAfter);
      setNotice("A 6-digit code was sent. It expires in 10 minutes.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to send the verification code.");
    } finally {
      setSending(false);
    }
  }

  async function verifyCode() {
    setError("");
    setNotice("");
    setVerifying(true);
    try {
      const response = await fetch("/api/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ email, code }),
      });
      const payload = await responseJson(response);
      if (!response.ok) throw new Error(responseMessage(payload, "Unable to verify the code."));
      onVerified();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to verify the code.");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <section className="mt-5 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6" aria-labelledby="email-otp-title">
      <p className="text-sm font-semibold text-accent">Step 3 · Identity verification</p>
      <h2 id="email-otp-title" className="mt-1 text-xl font-bold">Verify your email</h2>
      <p className="mt-1 text-sm leading-6 text-text-muted">We’ll email a 6-digit code to <span className="font-semibold text-text">{emailLabel(email)}</span>.</p>

      {error && <p role="alert" className="mt-4 rounded-xl border border-accent bg-bg-alt px-3 py-2 text-sm text-accent">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl border border-border bg-bg-alt px-3 py-2 text-sm text-text">{notice}</p>}

      <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div>
          <label htmlFor="email-otp-code" className="mb-1.5 block text-sm font-semibold">Verification code</label>
          <input id="email-otp-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="min-h-12 w-full rounded-xl border border-border bg-bg px-3 text-center text-xl font-bold tracking-[0.35em] text-text focus-visible:outline-accent" aria-describedby="email-otp-help" />
          <p id="email-otp-help" className="mt-1.5 text-xs text-text-muted">The code expires after 10 minutes. You have up to 5 attempts.</p>
        </div>
        <button type="button" onClick={() => void verifyCode()} disabled={verifying || code.length !== 6} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-btn-text hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
          <MailCheck size={17} aria-hidden="true" /> {verifying ? "Verifying…" : "Verify code"}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void sendCode()} disabled={sending || resendSeconds > 0} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline disabled:cursor-not-allowed disabled:text-text-muted disabled:no-underline">
          {sending ? "Sending…" : resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : notice ? "Resend code" : "Send code"}
        </button>
        {!notice && <span className="text-xs text-text-muted">Request a code to start email verification.</span>}
      </div>

      <button type="button" onClick={onBack} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt"><ArrowLeft size={16} aria-hidden="true" /> Back to selfie</button>
    </section>
  );
}
