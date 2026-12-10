import Link from "next/link";
import { headers } from "next/headers";
import { LocationForm } from "@/components/admin/location-form";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";

export default async function NewLocationPage() {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  return <div className="mx-auto w-full max-w-4xl space-y-6">
    <div><Link href="/admin/locations" className="text-sm font-medium text-text-muted hover:text-text">← Back to locations</Link><p className="mt-5 text-sm font-medium text-text-muted">Pickup Location Management</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Add a pickup location</h1><p className="mt-2 text-text-muted">Add the address, pickup charge and optional map details.</p></div>
    <LocationForm />
  </div>;
}
