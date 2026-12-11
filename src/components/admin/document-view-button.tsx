"use client";

import { useState } from "react";

export function DocumentViewButton({ documentId }: { documentId: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function openDocument() {
    setError("");
    const view = window.open("about:blank", "_blank");
    if (!view) {
      setError("Allow pop-ups to open this document.");
      return;
    }
    view.opener = null;
    setLoading(true);
    try {
      const response = await fetch(`/api/admin/documents/${encodeURIComponent(documentId)}/url`, {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok || !payload || typeof payload !== "object" || !("url" in payload) || typeof payload.url !== "string") {
        const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
          ? payload.error
          : "Unable to open this document.";
        throw new Error(message);
      }
      const signedUrl = new URL(payload.url);
      if (signedUrl.protocol !== "https:") throw new Error("The document link was invalid.");
      view.location.replace(signedUrl.toString());
    } catch (caught) {
      view.close();
      setError(caught instanceof Error ? caught.message : "Unable to open this document.");
    } finally {
      setLoading(false);
    }
  }

  return <div className="mt-2">
    <button type="button" onClick={openDocument} disabled={loading} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm font-semibold text-accent hover:bg-bg disabled:cursor-wait disabled:opacity-60">
      {loading ? "Opening..." : "View document"}
    </button>
    {error && <p role="alert" className="mt-1 text-xs text-accent">{error}</p>}
  </div>;
}
