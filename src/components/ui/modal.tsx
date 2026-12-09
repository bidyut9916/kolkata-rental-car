"use client";

import { useEffect, type ReactNode } from "react";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
};

export function Modal({ open, onClose, title, children }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-text/50 p-4" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section aria-labelledby="modal-title" aria-modal="true" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-bg p-6 shadow-xl" role="dialog">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-xl font-bold tracking-tight" id="modal-title">{title}</h2>
          <button aria-label="Close dialog" className="min-h-11 min-w-11 rounded-lg border border-border text-xl focus-visible:outline-accent" onClick={onClose} type="button">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}
