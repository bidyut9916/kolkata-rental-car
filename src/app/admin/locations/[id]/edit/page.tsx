import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { LocationForm } from "@/components/admin/location-form";
import { requireAdminPageSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { locations } from "@/lib/db/app-schema";

export default async function EditLocationPage({ params }: { params: Promise<{ id: string }> }) {
  const requestHeaders = await headers();
  await requireAdminPageSession(requestHeaders);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [location] = await db.select().from(locations).where(eq(locations.id, id)).limit(1);
  if (!location) notFound();
  return <div className="mx-auto w-full max-w-4xl space-y-6">
    <div><p className="text-sm font-medium text-text-muted">Pickup Location Management</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Edit {location.name}</h1><p className="mt-2 text-text-muted">Update address, pickup charge, map details or image.</p></div>
    <LocationForm location={location} />
  </div>;
}
