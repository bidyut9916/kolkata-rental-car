import type { ReactNode } from "react";
import { headers } from "next/headers";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { ADMIN_BOOTSTRAP_HEADER } from "@/lib/auth/admin-route-policy";
import { AdminShell } from "@/components/admin/admin-shell";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const requestHeaders = await headers();
  if (requestHeaders.get(ADMIN_BOOTSTRAP_HEADER) !== "1") {
    await requireAdminPageSession(requestHeaders);
  }

  if (requestHeaders.get(ADMIN_BOOTSTRAP_HEADER) === "1") return children;

  return <AdminShell>{children}</AdminShell>;
}
