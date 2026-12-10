"use server";

import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { env } from "@/lib/env";

export async function logoutAdmin() {
  const requestHeaders = await headers();
  const cookieHeader = (await cookies()).getAll().map(({ name, value }) => `${name}=${value}`).join("; ");
  const response = await auth.handler(new Request(new URL("/api/auth/sign-out", env.BETTER_AUTH_URL), {
    method: "POST",
    headers: { origin: env.BETTER_AUTH_URL, cookie: cookieHeader, ...(requestHeaders.get("x-forwarded-for") ? { "x-forwarded-for": requestHeaders.get("x-forwarded-for")! } : {}) },
  }));
  const cookieStore = await cookies();
  for (const value of response.headers.getSetCookie()) {
    for (const [name, cookie] of parseSetCookieHeader(value)) {
      cookieStore.set(name, cookie.value, toCookieOptions(cookie));
    }
  }
  redirect("/admin/login");
}
