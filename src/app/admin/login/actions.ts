"use server";

import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth/server";
import { db } from "@/lib/db/client";
import { twoFactor, user } from "@/lib/db/schema";
import { env } from "@/lib/env";

export type LoginActionState = {
  challenge?: boolean;
  email?: string;
  error?: string;
};

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
});
const codeSchema = z.string().regex(/^\d{6}$/);

function authUrl(path: string): string {
  return new URL(`/api/auth/${path}`, env.BETTER_AUTH_URL).toString();
}

async function authPost(path: string, body: Record<string, string>, cookieHeader?: string): Promise<Response> {
  const incomingHeaders = await headers();
  const forwardedIp = incomingHeaders.get("x-forwarded-for");
  return auth.handler(new Request(authUrl(path), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: env.BETTER_AUTH_URL,
      ...(forwardedIp ? { "x-forwarded-for": forwardedIp } : {}),
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
    },
    body: JSON.stringify(body),
  }));
}

function readResponseCookies(response: Response) {
  const values = new Map<string, { value: string; options: ReturnType<typeof toCookieOptions> }>();
  for (const setCookie of response.headers.getSetCookie()) {
    for (const [name, cookie] of parseSetCookieHeader(setCookie)) {
      values.set(name, { value: cookie.value, options: toCookieOptions(cookie) });
    }
  }
  return values;
}

async function applyResponseCookies(response: Response): Promise<void> {
  const cookieStore = await cookies();
  for (const [name, cookie] of readResponseCookies(response)) {
    cookieStore.set(name, cookie.value, cookie.options);
  }
}

function requestCookieHeader(): Promise<string> {
  return cookies().then((cookieStore) => cookieStore.getAll().map(({ name, value }) => `${name}=${value}`).join("; "));
}

export async function startAdminLogin(
  _previousState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Email or password is incorrect." };

  const [account] = await db.select({ id: user.id, role: user.role, twoFactorEnabled: user.twoFactorEnabled })
    .from(user)
    .where(eq(user.email, parsed.data.email))
    .limit(1);
  if (!account || !["owner", "developer"].includes(account.role) || !account.twoFactorEnabled) {
    return { error: "Email or password is incorrect." };
  }
  const [factor] = await db.select({ verified: twoFactor.verified }).from(twoFactor).where(eq(twoFactor.userId, account.id)).limit(1);
  if (!factor || factor.verified !== true) return { error: "Email or password is incorrect." };

  let response: Response;
  try {
    response = await authPost("sign-in/email", {
      email: parsed.data.email,
      password: parsed.data.password,
    });
  } catch {
    return { error: "Sign-in is temporarily unavailable. Try again." };
  }
  if (!response.ok) return { error: "Email or password is incorrect." };

  const data: unknown = await response.json();
  const challenge = z.object({
    twoFactorRedirect: z.literal(true),
    twoFactorMethods: z.array(z.string()),
  }).safeParse(data);
  if (!challenge.success || !challenge.data.twoFactorMethods.includes("totp")) {
    return { error: "Email or password is incorrect." };
  }

  await applyResponseCookies(response);
  return { challenge: true, email: parsed.data.email };
}

export async function verifyAdminLoginTotp(
  _previousState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const parsed = codeSchema.safeParse(formData.get("code"));
  if (!parsed.success) return { error: "Enter the 6-digit authenticator code." };

  const cookieHeader = await requestCookieHeader();
  if (!cookieHeader) notFound();
  let response: Response;
  try {
    response = await authPost("two-factor/verify-totp", { code: parsed.data }, cookieHeader);
  } catch {
    return { error: "Verification is temporarily unavailable. Try again." };
  }
  if (!response.ok) return { error: "That code was not accepted or the challenge expired. Start again." };

  await applyResponseCookies(response);
  redirect("/admin");
}
