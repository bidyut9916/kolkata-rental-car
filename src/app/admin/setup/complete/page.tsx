import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { connection } from "next/server";
import { auth } from "@/lib/auth/server";
import { getVerifiedAdminSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { user, twoFactor, verification } from "@/lib/db/schema";
import { TotpSetup } from "./totp-setup";
import { RecoveryCodes } from "./recovery-codes";
import { recoveryMarkerId } from "./recovery-security";

export const metadata: Metadata = {
  title: "Admin account security setup",
  robots: { index: false, follow: false },
};

export default async function SetupCompletePage() {
  await connection();
  const context = await auth.$context;
  if ((await context.internalAdapter.countTotalUsers()) !== 1) notFound();
  const [owner] = await db.select().from(user).limit(1);
  if (!owner || owner.role !== "owner") notFound();

  if (owner.twoFactorEnabled) {
    const requestHeaders = await headers();
    const session = await getVerifiedAdminSession(requestHeaders);
    if (!session || session.user.id !== owner.id || session.user.role !== "owner" || !session.user.twoFactorEnabled) notFound();

    const [factor] = await db
      .select({ verified: twoFactor.verified })
      .from(twoFactor)
      .where(eq(twoFactor.userId, owner.id))
      .limit(1);
    if (!factor || factor.verified !== true) notFound();

    const [shownMarker] = await db
      .select({ id: verification.id })
      .from(verification)
      .where(eq(verification.id, recoveryMarkerId("shown", owner.id)))
      .limit(1);
    const [confirmedMarker] = await db
      .select({ id: verification.id })
      .from(verification)
      .where(eq(verification.id, recoveryMarkerId("confirmed", owner.id)))
      .limit(1);

    return (
      <main className="mx-auto flex min-h-screen w-full max-w-lg items-center px-4 py-10">
        <section aria-labelledby="setup-complete-heading" className="w-full rounded-xl border border-border bg-bg p-6 shadow-sm sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-accent">Recovery setup</p>
          <h1 className="mt-2 text-2xl font-bold" id="setup-complete-heading">Save your recovery codes</h1>
          <p className="mt-3 text-sm leading-6 text-text-muted">These one-time codes can restore access if you lose your authenticator. Store them somewhere private and separate from your phone.</p>
          <RecoveryCodes alreadyShown={Boolean(shownMarker)} confirmed={Boolean(confirmedMarker)} />
        </section>
      </main>
    );
  }

  const enrollment = await db
    .select({ id: twoFactor.id })
    .from(twoFactor)
    .where(eq(twoFactor.userId, owner.id))
    .limit(1);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg items-center px-4 py-10">
      <section aria-labelledby="setup-complete-heading" className="w-full rounded-xl border border-border bg-bg p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-accent">Initial account setup</p>
        <h1 className="mt-2 text-2xl font-bold" id="setup-complete-heading">Secure the owner account</h1>
        <p className="mt-3 text-sm leading-6 text-text-muted">The initial setup route is disabled. Enroll and verify an authenticator before using admin features.</p>
        <TotpSetup enrollmentStarted={enrollment.length > 0} />
      </section>
    </main>
  );
}
