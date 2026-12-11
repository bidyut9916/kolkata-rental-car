"use client";

import { useActionState } from "react";
import {
  initialEmailSettingsActionState,
  sendNotificationEmailVerification,
  sendNotificationTestEmail,
  verifyNotificationEmail,
} from "@/app/admin/email/actions";

const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base focus-visible:outline-accent";

export function EmailSettingsForms({ currentEmail, pendingEmail }: { currentEmail: string | null; pendingEmail: string | null }) {
  const [requestState, requestAction, requestPending] = useActionState(sendNotificationEmailVerification, initialEmailSettingsActionState);
  const [verifyState, verifyAction, verifyPending] = useActionState(verifyNotificationEmail, initialEmailSettingsActionState);
  const [testState, testAction, testPending] = useActionState(sendNotificationTestEmail, initialEmailSettingsActionState);

  return <div className="space-y-5">
    <section className="space-y-4 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <div><h2 className="text-lg font-bold">Notification email</h2><p className="mt-1 text-sm leading-6 text-text-muted">Booking and system notifications go to the active address. A new address only becomes active after verification.</p></div>
      <p className="rounded-xl bg-bg-alt p-3 text-sm"><span className="font-semibold">Current address:</span> {currentEmail ?? "Not configured"}</p>
      <form action={requestAction} className="space-y-3">
        <label className="block text-sm font-medium">New notification email<input className={inputClass} type="email" name="email" required maxLength={254} defaultValue={pendingEmail ?? currentEmail ?? ""} autoComplete="email" /></label>
        {requestState.error && <p role="alert" className="text-sm font-medium text-accent">{requestState.error}</p>}
        {requestState.success && <p role="status" className="text-sm font-medium">{requestState.success}</p>}
        <button type="submit" disabled={requestPending} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-btn px-5 text-sm font-semibold text-btn-text disabled:opacity-60">{requestPending ? "Sending…" : "Send verification code"}</button>
      </form>
      {pendingEmail && <form action={verifyAction} className="space-y-3 rounded-xl border border-border p-4">
        <p className="text-sm leading-6">Enter the six-digit code sent to <span className="font-semibold">{pendingEmail}</span>. The code expires in 10 minutes.</p>
        <label className="block text-sm font-medium">Verification code<input className={`${inputClass} max-w-xs tracking-[0.3em]`} type="text" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required /></label>
        {verifyState.error && <p role="alert" className="text-sm font-medium text-accent">{verifyState.error}</p>}
        {verifyState.success && <p role="status" className="text-sm font-medium">{verifyState.success}</p>}
        <button type="submit" disabled={verifyPending} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-bg-alt px-5 text-sm font-semibold disabled:opacity-60">{verifyPending ? "Verifying…" : "Verify and activate"}</button>
      </form>}
    </section>

    <section className="space-y-3 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6">
      <div><h2 className="text-lg font-bold">Send a test email</h2><p className="mt-1 text-sm leading-6 text-text-muted">Send a test message to the active notification address to confirm delivery is working.</p></div>
      <form action={testAction} className="space-y-3">
        {testState.error && <p role="alert" className="text-sm font-medium text-accent">{testState.error}</p>}
        {testState.success && <p role="status" className="text-sm font-medium">{testState.success}</p>}
        <button type="submit" disabled={testPending || !currentEmail} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-bg-alt px-5 text-sm font-semibold disabled:opacity-60">{testPending ? "Sending…" : "Send test email"}</button>
      </form>
    </section>
  </div>;
}
