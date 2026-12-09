"use server";

import { timingSafeEqual } from "node:crypto";
import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth/server";
import { db } from "@/lib/db/client";
import { twoFactor, user } from "@/lib/db/schema";
import { env } from "@/lib/env";
import type { TotpSetupState } from "../complete/actions";

const secondAccountSchema = z
  .object({
    token: z.string().min(1).max(512),
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
    password: z.string().min(12).max(128)
      .regex(/[a-z]/, "Password must include lowercase, uppercase, and a number.")
      .regex(/[A-Z]/, "Password must include lowercase, uppercase, and a number.")
      .regex(/[0-9]/, "Password must include lowercase, uppercase, and a number."),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

function secretsMatch(actual: string, expected: string): boolean {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

function authUrl(path: string): string {
  return new URL(`/api/auth/${path}`, env.BETTER_AUTH_URL).toString();
}

async function callAuth(path: string, body: Record<string, string>, cookieHeader?: string) {
  return auth.handler(new Request(authUrl(path), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: env.BETTER_AUTH_URL,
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

function cookieHeader(response: Response): string {
  return [...readResponseCookies(response)].map(([name, cookie]) => `${name}=${cookie.value}`).join("; ");
}

async function verifyBootstrapState() {
  const [admins, ownerFactors] = await Promise.all([
    db.select().from(user).limit(3),
    db.select({ userId: twoFactor.userId, verified: twoFactor.verified }).from(twoFactor),
  ]);
  const owner = admins.find((admin) => admin.role === "owner");
  if (admins.some((admin) => admin.role !== "owner" && admin.role !== "developer")) notFound();
  if (!owner || !owner.twoFactorEnabled || ownerFactors.find((factor) => factor.userId === owner.id)?.verified !== true) notFound();
  if (admins.length < 1 || admins.length > 2) notFound();
  const developer = admins.find((admin) => admin.role === "developer");
  if (developer && admins.length !== 2) notFound();
  if (!developer && admins.length !== 1) notFound();
  return { owner, developer };
}

export async function createSecondAdmin(
  _previousState: TotpSetupState,
  formData: FormData,
): Promise<TotpSetupState> {
  const values = secondAccountSchema.safeParse({
    token: formData.get("token"),
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!values.success) return { error: "Check the invitation token, account details, and password requirements." };
  if (!env.SETUP_TOKEN || !secretsMatch(values.data.token, env.SETUP_TOKEN)) notFound();

  const { developer } = await verifyBootstrapState();
  if (developer && (developer.email !== values.data.email || developer.twoFactorEnabled)) notFound();

  const context = await auth.$context;
  let developerId = developer?.id;
  if (!developer) {
    const hashedPassword = await context.password.hash(values.data.password);
    let createdUserId: string | undefined;
    try {
      const createdUser = await context.internalAdapter.createUser({
        name: values.data.name,
        email: values.data.email,
        emailVerified: false,
        role: "developer",
      }, { method: "admin" });
      createdUserId = createdUser.id;
      developerId = createdUser.id;
      await context.internalAdapter.createAccount({
        accountId: createdUser.id,
        providerId: "credential",
        userId: createdUser.id,
        password: hashedPassword,
      });
    } catch {
      if (createdUserId) {
        try {
          await context.internalAdapter.deleteUser(createdUserId);
        } catch {
          // Keep database details private in the public response.
        }
      }
      return { error: "The developer account could not be created. Check the database and try again." };
    }
  }

  const signIn = await callAuth("sign-in/email", {
    email: values.data.email,
    password: values.data.password,
  });
  if (!signIn.ok) return { error: "Developer credentials could not be verified." };
  const authCookies = cookieHeader(signIn);
  if (!authCookies) return { error: "A secure setup session could not be created. Try again." };
  if (!developerId) notFound();

  const [existingFactor] = await db
    .select({ id: twoFactor.id })
    .from(twoFactor)
    .where(eq(twoFactor.userId, developerId))
    .limit(1);
  if (existingFactor) {
    await applyResponseCookies(signIn);
    return { pending: true };
  }

  let response: Response;
  try {
    response = await callAuth("two-factor/enable", {
      method: "totp",
      password: values.data.password,
      issuer: "Kolkata Car Rental",
    }, authCookies);
  } catch {
    return { error: "Developer authenticator enrollment could not be started. Try again." };
  }
  if (!response.ok) return { error: "Developer authenticator enrollment could not be started. Try again." };

  const result: unknown = await response.json();
  const parsedResult = z.object({ method: z.literal("totp"), totpURI: z.string().url() }).safeParse(result);
  if (!parsedResult.success) return { error: "Authenticator enrollment returned invalid setup data." };
  const secret = new URL(parsedResult.data.totpURI).searchParams.get("secret");
  if (!secret || !/^[A-Z2-7]+$/.test(secret)) return { error: "Authenticator enrollment returned an invalid secret." };

  await applyResponseCookies(signIn);
  return { totpUri: parsedResult.data.totpURI, secret };
}
