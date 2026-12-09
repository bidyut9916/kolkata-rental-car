"use client";

import { useActionState } from "react";
import { authorizeSetup, createFirstAdmin } from "./actions";

const initialState = {};

function StatusMessage({ state }: { state: { error?: string; success?: string } }) {
  if (!state.error && !state.success) return null;
  return (
    <p
      aria-live="polite"
      className={`mt-4 rounded-md border p-3 text-sm ${state.error ? "border-accent text-accent" : "border-border bg-bg-alt text-text"}`}
    >
      {state.error ?? state.success}
    </p>
  );
}

export function SetupForm({ authorized }: { authorized: boolean }) {
  const [tokenState, tokenAction, tokenPending] = useActionState(authorizeSetup, initialState);
  const [accountState, accountAction, accountPending] = useActionState(createFirstAdmin, initialState);

  if (!authorized) {
    return (
      <form action={tokenAction} className="mt-6 space-y-4">
        <label className="block space-y-2 text-sm font-medium" htmlFor="setup-token">
          Setup token
          <input
            autoComplete="off"
            className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal"
            id="setup-token"
            maxLength={512}
            name="token"
            required
            type="password"
          />
        </label>
        <button
          className="w-full rounded-md bg-btn px-4 py-3 font-semibold text-btn-text disabled:opacity-60"
          disabled={tokenPending}
          type="submit"
        >
          {tokenPending ? "Checking…" : "Continue"}
        </button>
        <StatusMessage state={tokenState} />
      </form>
    );
  }

  return (
    <form action={accountAction} className="mt-6 space-y-4">
      <label className="block space-y-2 text-sm font-medium" htmlFor="owner-name">
        Name
        <input className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal" id="owner-name" maxLength={100} minLength={2} name="name" required />
      </label>
      <label className="block space-y-2 text-sm font-medium" htmlFor="owner-email">
        Email
        <input className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal" autoComplete="email" id="owner-email" maxLength={254} name="email" required type="email" />
      </label>
      <label className="block space-y-2 text-sm font-medium" htmlFor="owner-password">
        Password
        <input className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal" autoComplete="new-password" id="owner-password" maxLength={128} minLength={12} name="password" required type="password" />
        <span className="block font-normal text-text-muted">At least 12 characters, including uppercase, lowercase, and a number.</span>
      </label>
      <label className="block space-y-2 text-sm font-medium" htmlFor="owner-password-confirm">
        Confirm password
        <input className="w-full rounded-md border border-border bg-bg px-3 py-2 font-normal" autoComplete="new-password" id="owner-password-confirm" maxLength={128} minLength={12} name="confirmPassword" required type="password" />
      </label>
      <button
        className="w-full rounded-md bg-btn px-4 py-3 font-semibold text-btn-text disabled:opacity-60"
        disabled={accountPending}
        type="submit"
      >
        {accountPending ? "Creating account…" : "Create owner account"}
      </button>
      <StatusMessage state={accountState} />
    </form>
  );
}
