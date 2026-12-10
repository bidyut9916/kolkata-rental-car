import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { env } from "@/lib/env";
import { equalSecret, setupCookieName, setupCookieValue } from "./setup-security";
import { isInitialSetupAllowed } from "./setup-eligibility";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = {
  title: "Initial admin setup",
  robots: { index: false, follow: false },
};

export default function AdminSetupPage() {
  const setupToken = env.SETUP_TOKEN;
  if (!setupToken) notFound();

  return <Suspense fallback={<main className="min-h-screen bg-bg" aria-busy="true" aria-label="Loading setup" />}><InitialAdminSetup /></Suspense>;
}

async function InitialAdminSetup() {
  const setupToken = env.SETUP_TOKEN;
  if (!setupToken) notFound();
  await connection();
  const context = await auth.$context;
  const adminCount = await context.internalAdapter.countTotalUsers();
  if (!isInitialSetupAllowed(adminCount, Boolean(setupToken))) notFound();

  const cookieStore = await cookies();
  const suppliedCookie = cookieStore.get(setupCookieName)?.value;
  const authorized = Boolean(
    suppliedCookie && equalSecret(suppliedCookie, setupCookieValue(setupToken)),
  );

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg items-center px-4 py-10">
      <section aria-labelledby="setup-heading" className="w-full rounded-xl border border-border bg-bg p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-accent">One-time setup</p>
        <h1 className="mt-2 text-2xl font-bold" id="setup-heading">Create the first admin account</h1>
        <p className="mt-3 text-sm leading-6 text-text-muted">
          This creates the owner account only while the database has no users. Authenticator enrollment is the next required setup step.
        </p>
        <SetupForm authorized={authorized} />
      </section>
    </main>
  );
}
