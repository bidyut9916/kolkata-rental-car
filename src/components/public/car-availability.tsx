"use client";

import { useEffect, useState } from "react";

type Props = { carId: string; carName: string; startAt: number; endAt: number };
type Status = "checking" | "available" | "unavailable" | "error";

export function CarAvailability({ carId, carName, startAt, endAt }: Props) {
  const [status, setStatus] = useState<Status>("checking");
  const [availableAfterDays, setAvailableAfterDays] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ carId, startAt: String(startAt), endAt: String(endAt) });
    fetch(`/api/availability?${params.toString()}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Availability request failed");
        return response.json() as Promise<{ isAvailable: boolean; availableAfterDays?: number }>;
      })
      .then((result) => {
        setStatus(result.isAvailable ? "available" : "unavailable");
        setAvailableAfterDays(Number.isSafeInteger(result.availableAfterDays) && result.availableAfterDays! > 0 ? result.availableAfterDays! : null);
      })
      .catch(() => { if (!controller.signal.aborted) setStatus("error"); });
    return () => controller.abort();
  }, [carId, startAt, endAt]);

  const label = status === "available" ? "Available tomorrow"
    : status === "unavailable" ? availableAfterDays == null ? "Unavailable tomorrow" : `Available after ${availableAfterDays} ${availableAfterDays === 1 ? "day" : "days"}`
      : status === "error" ? "Check dates" : "Checking tomorrow";

  return (
    <>
      <span role="status" aria-live="polite" className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status === "available" ? "bg-bg-alt text-text" : status === "checking" ? "bg-bg-alt text-text-muted" : "bg-accent/10 text-accent"}`}>
        {label}
      </span>
      <a href={`/book?carId=${encodeURIComponent(carId)}`} aria-label={`${status === "available" ? "Book" : "Choose dates for"} ${carName}`} className={`inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold ${status === "available" ? "bg-accent text-btn-text hover:opacity-90" : "border border-border text-text hover:bg-bg-alt"}`}>
        {status === "available" ? "Book now" : "Choose dates"}
      </a>
    </>
  );
}
