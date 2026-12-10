import type { ReactNode } from "react";
import { headers } from "next/headers";
import { AdminShell } from "@/components/admin/admin-shell";
import { ADMIN_BOOTSTRAP_HEADER } from "@/lib/auth/admin-route-policy";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";

export async function AdminRouteGate({ children }: { children: ReactNode }) {
  const requestHeaders = await headers();
  if (requestHeaders.get(ADMIN_BOOTSTRAP_HEADER) === "1") return children;
  await requireAdminPageSession(requestHeaders);
  return <AdminShell>{children}</AdminShell>;
}
