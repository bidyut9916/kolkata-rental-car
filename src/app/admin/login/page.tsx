import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { AdminLoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Admin login",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session && ["owner", "developer"].includes(session.user.role ?? "") && session.user.twoFactorEnabled) {
    redirect("/admin");
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md items-center px-4 py-10">
      <section aria-labelledby="admin-login-heading" className="w-full rounded-xl border border-border bg-bg p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-accent">Secure access</p>
        <h1 className="mt-2 text-2xl font-bold" id="admin-login-heading">Admin login</h1>
        <p className="mt-3 text-sm leading-6 text-text-muted">Sign in with your admin email and password, then verify with your authenticator app.</p>
        <AdminLoginForm />
      </section>
    </main>
  );
}
