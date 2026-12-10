import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getVerifiedAdminSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { twoFactor, user, verification } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { RecoveryCodes } from "../complete/recovery-codes";
import { recoveryMarkerId } from "../complete/recovery-security";
import { SecondAdminSetup } from "./second-setup";

export const metadata: Metadata = {
  title: "Second admin setup",
  robots: { index: false, follow: false },
};

export default async function SecondAdminSetupPage() {
  if (!env.SETUP_TOKEN) notFound();
  await connection();

  const admins = await db.select().from(user).limit(3);
  if (admins.length < 1 || admins.length > 2) notFound();
  const owner = admins.find((admin) => admin.role === "owner");
  const developer = admins.find((admin) => admin.role === "developer");
  if (!owner || !owner.twoFactorEnabled || admins.some((admin) => admin.role !== "owner" && admin.role !== "developer")) notFound();
  if ((developer && admins.length !== 2) || (!developer && admins.length !== 1)) notFound();

  const [ownerFactor] = await db
    .select({ verified: twoFactor.verified })
    .from(twoFactor)
    .where(eq(twoFactor.userId, owner.id))
    .limit(1);
  if (!ownerFactor || ownerFactor.verified !== true) notFound();

  if (developer?.twoFactorEnabled) {
    const requestHeaders = await headers();
    const session = await getVerifiedAdminSession(requestHeaders);
    if (!session || session.user.id !== developer.id || session.user.role !== "developer" || !session.user.twoFactorEnabled) notFound();

    const [factor] = await db
      .select({ verified: twoFactor.verified })
      .from(twoFactor)
      .where(eq(twoFactor.userId, developer.id))
      .limit(1);
    if (!factor || factor.verified !== true) notFound();

    const [shownMarker] = await db
      .select({ id: verification.id })
      .from(verification)
      .where(eq(verification.id, recoveryMarkerId("shown", developer.id)))
      .limit(1);
    const [confirmedMarker] = await db
      .select({ id: verification.id })
      .from(verification)
      .where(eq(verification.id, recoveryMarkerId("confirmed", developer.id)))
      .limit(1);

    return (
      <main className="mx-auto flex min-h-screen w-full max-w-lg items-center px-4 py-10">
        <section aria-labelledby="second-admin-heading" className="w-full rounded-xl border border-border bg-bg p-6 shadow-sm sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-accent">Developer security</p>
          <h1 className="mt-2 text-2xl font-bold" id="second-admin-heading">Save developer recovery codes</h1>
          <p className="mt-3 text-sm leading-6 text-text-muted">These codes belong only to the developer account. Save them privately and confirm before finishing setup.</p>
          <RecoveryCodes alreadyShown={Boolean(shownMarker)} confirmed={Boolean(confirmedMarker)} />
        </section>
      </main>
    );
  }

  const factorQuery = developer
    ? db.select({ id: twoFactor.id }).from(twoFactor).where(eq(twoFactor.userId, developer.id)).limit(1)
    : Promise.resolve([]);
  const enrollment = await factorQuery;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg items-center px-4 py-10">
      <section aria-labelledby="second-admin-heading" className="w-full rounded-xl border border-border bg-bg p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-accent">Second admin setup</p>
        <h1 className="mt-2 text-2xl font-bold" id="second-admin-heading">Set up the developer account</h1>
        <p className="mt-3 text-sm leading-6 text-text-muted">The owner already has a separate authenticator. This setup-token flow can create only one developer account, with its own password, TOTP secret, and recovery codes.</p>
        <SecondAdminSetup enrollmentStarted={enrollment.length > 0} />
      </section>
    </main>
  );
}
