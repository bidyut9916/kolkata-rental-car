"use server";

import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth/server";
import { db } from "@/lib/db/client";
import { user as userTable, twoFactor } from "@/lib/db/schema";
import { env } from "@/lib/env";

export type TotpSetupState = {
  error?: string;
  pending?: boolean;
  secret?: string;
  totpUri?: string;
  verified?: boolean;
};

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
});
const codeSchema = z.string().regex(/^\d{6}$/);

function authUrl(path: string): string {
  return new URL(`/api/auth/${path}`, env.BETTER_AUTH_URL).toString();
}

async function callAuth(path: string, body: Record<string, string>, cookieHeader?: string) {
  return auth.handler(
    new Request(authUrl(path), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: env.BETTER_AUTH_URL,
        ...(cookieHeader ? { cookie: cookieHeader } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

function responseCookies(response: Response): Map<string, { attributes: ReturnType<typeof toCookieOptions>; value: string }> {
  const result = new Map<string, { attributes: ReturnType<typeof toCookieOptions>; value: string }>();
  for (const header of response.headers.getSetCookie()) {
    for (const [name, cookie] of parseSetCookieHeader(header)) {
      result.set(name, { value: cookie.value, attributes: toCookieOptions(cookie) });
    }
  }
  return result;
}

async function saveResponseCookies(response: Response): Promise<void> {
  const cookieStore = await cookies();
  for (const [name, cookie] of responseCookies(response)) {
    cookieStore.set(name, cookie.value, cookie.attributes);
  }
}

function cookieHeaderFrom(response: Response): string {
  return [...responseCookies(response)]
    .map(([name, cookie]) => `${name}=${cookie.value}`)
    .join("; ");
}

export async function beginTotpSetup(
  _previousState: TotpSetupState,
  formData: FormData,
): Promise<TotpSetupState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Enter the owner email and password." };

  const context = await auth.$context;
  if ((await context.internalAdapter.countTotalUsers()) !== 1) notFound();
  const [user] = await db
    .select()
    .from(userTable)
    .where(eq(userTable.email, parsed.data.email))
    .limit(1);
  if (!user || user.role !== "owner" || user.twoFactorEnabled) notFound();

  const existingEnrollment = await db
    .select({ id: twoFactor.id })
    .from(twoFactor)
    .where(eq(twoFactor.userId, user.id))
    .limit(1);
  const signIn = await callAuth("sign-in/email", {
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (!signIn.ok) return { error: "Owner credentials could not be verified." };

  const cookieHeader = cookieHeaderFrom(signIn);
  if (!cookieHeader) return { error: "A secure setup session could not be created. Try again." };

  if (existingEnrollment.length) {
    await saveResponseCookies(signIn);
    return { pending: true };
  }

  let response: Response;
  try {
    response = await callAuth(
      "two-factor/enable",
      { method: "totp", password: parsed.data.password, issuer: "Kolkata Car Rental" },
      cookieHeader,
    );
  } catch {
    return { error: "Authenticator enrollment could not be started. Try again." };
  }
  if (!response.ok) return { error: "Authenticator enrollment could not be started. Try again." };

  const data: unknown = await response.json();
  const totpResponse = z.object({ method: z.literal("totp"), totpURI: z.string().url() }).safeParse(data);
  if (!totpResponse.success) return { error: "Authenticator enrollment returned invalid setup data." };
  const secret = new URL(totpResponse.data.totpURI).searchParams.get("secret");
  if (!secret || !/^[A-Z2-7]+$/.test(secret)) return { error: "Authenticator enrollment returned an invalid secret." };

  await saveResponseCookies(signIn);
  return { totpUri: totpResponse.data.totpURI, secret };
}

export async function verifyFirstTotp(
  _previousState: TotpSetupState,
  formData: FormData,
): Promise<TotpSetupState> {
  const parsed = codeSchema.safeParse(formData.get("code"));
  if (!parsed.success) return { error: "Enter the 6-digit code from your authenticator app." };

  const requestHeaders = await headers();
  const session = await auth.api.getSession({
    headers: requestHeaders,
    query: { disableCookieCache: true, disableRefresh: true },
  });
  if (
    !session ||
    !["owner", "developer"].includes(session.user.role ?? "") ||
    session.user.twoFactorEnabled
  ) {
    notFound();
  }

  const response = await auth.handler(
    new Request(authUrl("two-factor/verify-totp"), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: requestHeaders.get("cookie") ?? "",
        origin: env.BETTER_AUTH_URL,
      },
      body: JSON.stringify({ code: parsed.data }),
    }),
  );
  if (!response.ok) return { error: "That code was not accepted. Check the time on your phone and try again." };

  await saveResponseCookies(response);
  return { verified: true };
}
