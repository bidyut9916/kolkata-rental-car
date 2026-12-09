"use client";

import { useActionState } from "react";
import { startAdminLogin, verifyAdminLoginTotp } from "./actions";
import type { LoginActionState } from "./actions";

const initialState: LoginActionState = {};

function StatusMessage({ error }: { error?: string }) {
  if (!error) return null;
  return <p aria-live="polite" className="mt-4 rounded-md border border-accent p-3 text-sm text-accent">{error}</p>;
}

function TotpForm({ email }: { email?: string }) {
  const [state, action, pending] = useActionState(verifyAdminLoginTotp, initialState);
  return (
    <form action={action} className="mt-6 space-y-4">
      {email ? <p className="text-sm text-text-muted">Authenticator challenge for <span className="font-medium text-text">{email}</span></p> : null}
      <label className="block space-y-2 text-sm font-medium" htmlFor="admin-totp-code">
        6-digit authenticator code
        <input autoComplete="one-time-code" className="w-full rounded-md border border-border bg-bg px-3 py-3 text-center font-mono text-xl tracking-[0.35em]" id="admin-totp-code" inputMode="numeric" maxLength={6} minLength={6} name="code" pattern="[0-9]{6}" required />
      </label>
      <button className="w-full rounded-md bg-btn px-4 py-3 font-semibold text-btn-text disabled:opacity-60" disabled={pending} type="submit">
        {pending ? "Verifying…" : "Verify and sign in"}
      </button>
      <StatusMessage error={state.error} />
      <p className="text-sm text-text-muted">Lost access to your authenticator? Contact the owner to arrange a secure reset.</p>
      <a className="inline-block text-sm font-medium text-accent underline underline-offset-4" href="/admin/login">Start sign-in again</a>
    </form>
  );
}

export function AdminLoginForm() {
  const [state, action, pending] = useActionState(startAdminLogin, initialState);
  if (state.challenge) {
    return <TotpForm email={state.email} />;
  }

  return (
    <form action={action} className="mt-6 space-y-4">
      <label className="block space-y-2 text-sm font-medium" htmlFor="admin-email">
        Email
        <input autoComplete="username" className="w-full rounded-md border border-border bg-bg px-3 py-3 font-normal" id="admin-email" maxLength={254} name="email" required type="email" />
      </label>
      <label className="block space-y-2 text-sm font-medium" htmlFor="admin-password">
        Password
        <input autoComplete="current-password" className="w-full rounded-md border border-border bg-bg px-3 py-3 font-normal" id="admin-password" maxLength={128} name="password" required type="password" />
      </label>
      <button className="w-full rounded-md bg-btn px-4 py-3 font-semibold text-btn-text disabled:opacity-60" disabled={pending} type="submit">
        {pending ? "Signing in…" : "Continue"}
      </button>
      <StatusMessage error={state.error} />
    </form>
  );
}
