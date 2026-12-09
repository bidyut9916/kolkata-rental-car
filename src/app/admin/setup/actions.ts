"use server";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth/server";
import { env } from "@/lib/env";
import { equalSecret, setupCookieMaxAge, setupCookieName, setupCookiePath, setupCookieValue } from "./setup-security";

export type SetupActionState = {
  error?: string;
  success?: string;
};

const tokenSchema = z.string().trim().min(1).max(512);
const accountSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
    password: z
      .string()
      .min(12)
      .max(128)
      .regex(/[a-z]/, "Password must contain a lowercase letter.")
      .regex(/[A-Z]/, "Password must contain an uppercase letter.")
      .regex(/[0-9]/, "Password must contain a number."),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

async function hasNoUsers(): Promise<boolean> {
  const context = await auth.$context;
  return (await context.internalAdapter.countTotalUsers()) === 0;
}

export async function authorizeSetup(
  _previousState: SetupActionState,
  formData: FormData,
): Promise<SetupActionState> {
  const configuredToken = env.SETUP_TOKEN;
  const parsedToken = tokenSchema.safeParse(formData.get("token"));
  if (!configuredToken || !parsedToken.success || !equalSecret(parsedToken.data, configuredToken)) {
    notFound();
  }
  if (!(await hasNoUsers())) notFound();

  const cookieStore = await cookies();
  cookieStore.set(setupCookieName, setupCookieValue(configuredToken), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: setupCookiePath,
    maxAge: setupCookieMaxAge,
  });
  return { success: "Setup token accepted. Create the owner account before this authorization expires." };
}

export async function createFirstAdmin(
  _previousState: SetupActionState,
  formData: FormData,
): Promise<SetupActionState> {
  const configuredToken = env.SETUP_TOKEN;
  const cookieStore = await cookies();
  const authorization = cookieStore.get(setupCookieName)?.value;
  if (
    !configuredToken ||
    !authorization ||
    !equalSecret(authorization, setupCookieValue(configuredToken))
  ) {
    notFound();
  }

  const parsed = accountSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { error: "Check the name, email, and password requirements, then try again." };
  if (!(await hasNoUsers())) notFound();

  const context = await auth.$context;
  const hashedPassword = await context.password.hash(parsed.data.password);
  let createdUserId: string | undefined;
  try {
    const createdUser = await context.internalAdapter.createUser(
      {
        name: parsed.data.name,
        email: parsed.data.email,
        emailVerified: false,
        role: "owner",
      },
      { method: "admin" },
    );
    createdUserId = createdUser.id;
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
        // Keep the public response generic; never leak adapter or database details.
      }
    }
    return { error: "The owner account could not be created. Verify the setup database and try again." };
  }

  cookieStore.delete(setupCookieName);
  redirect("/admin/setup/complete");
}
