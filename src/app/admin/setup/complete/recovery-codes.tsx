"use client";

import { useActionState } from "react";
import { confirmRecoveryCodes, revealRecoveryCodes } from "./recovery-actions";
import type { RecoveryCodesState } from "./recovery-actions";

const initialState: RecoveryCodesState = {};

function StatusMessage({ state }: { state: RecoveryCodesState }) {
  if (!state.error && !state.confirmed) return null;
  return (
    <p aria-live="polite" className={`mt-4 rounded-md border p-3 text-sm ${state.error ? "border-accent text-accent" : "border-border bg-bg-alt text-text"}`}>
      {state.error ?? "Recovery codes saved and confirmed. Keep them somewhere private and secure."}
    </p>
  );
}

function ConfirmSavedForm({ state }: { state: RecoveryCodesState }) {
  const [confirmationState, action, pending] = useActionState(confirmRecoveryCodes, initialState);
  return (
    <form action={action} className="mt-5 space-y-4">
      <label className="flex items-start gap-3 text-sm leading-6">
        <input className="mt-1 size-4 accent-accent" name="saved" required type="checkbox" />
        <span>I have saved these recovery codes somewhere private and can access them if I lose my authenticator.</span>
      </label>
      <button className="w-full rounded-md bg-btn px-4 py-3 font-semibold text-btn-text disabled:opacity-60" disabled={pending} type="submit">
        {pending ? "Saving confirmation…" : "Confirm recovery codes saved"}
      </button>
      <StatusMessage state={confirmationState.error ? confirmationState : state} />
    </form>
  );
}

function downloadCodes(codes: string[]) {
  const file = new Blob([`Kolkata Car Rental recovery codes\n\n${codes.join("\n")}\n`], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "kolkata-car-rental-recovery-codes.txt";
  link.click();
  URL.revokeObjectURL(url);
}

export function RecoveryCodes({ alreadyShown, confirmed }: { alreadyShown: boolean; confirmed: boolean }) {
  const [state, revealAction, pending] = useActionState(revealRecoveryCodes, initialState);

  if (confirmed || state.confirmed) {
    return <StatusMessage state={{ confirmed: true }} />;
  }

  if (state.codes) {
    return (
      <div className="mt-6 space-y-5">
        <p className="text-sm leading-6 text-text-muted">Each code can be used once if you cannot access your authenticator. These codes are shown only once; download or print them before confirming.</p>
        <ol aria-label="One-time recovery codes" className="grid grid-cols-1 gap-2 rounded-md border border-border bg-bg-alt p-4 font-mono text-sm sm:grid-cols-2">
          {state.codes.map((code, index) => <li className="rounded bg-bg px-3 py-2" key={`${index}-${code}`}>{code}</li>)}
        </ol>
        <button className="w-full rounded-md border border-border px-4 py-3 font-semibold" onClick={() => downloadCodes(state.codes!)} type="button">
          Download recovery codes
        </button>
        <ConfirmSavedForm state={state} />
      </div>
    );
  }

  if (alreadyShown) {
    return (
      <div className="mt-6 space-y-4">
        <p className="text-sm leading-6 text-text-muted">Recovery codes were already displayed and cannot be shown again. If you saved them, confirm below. If you did not, do not proceed until an administrator resets the recovery codes.</p>
        <ConfirmSavedForm state={state} />
        <StatusMessage state={state} />
      </div>
    );
  }

  return (
    <form action={revealAction} className="mt-6 space-y-4">
      <p className="text-sm leading-6 text-text-muted">Generate and save the recovery codes now. They will not be displayed again after this step.</p>
      <button className="w-full rounded-md bg-btn px-4 py-3 font-semibold text-btn-text disabled:opacity-60" disabled={pending} type="submit">
        {pending ? "Preparing recovery codes…" : "Show recovery codes once"}
      </button>
      <StatusMessage state={state} />
    </form>
  );
}
