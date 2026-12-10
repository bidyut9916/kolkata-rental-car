import type { ReactNode } from "react";
import { Suspense } from "react";
import { AdminRouteGate } from "@/components/admin/admin-route-gate";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-bg-alt" aria-busy="true" aria-label="Loading admin panel" />}>
    <AdminRouteGate>{children}</AdminRouteGate>
  </Suspense>;
}
