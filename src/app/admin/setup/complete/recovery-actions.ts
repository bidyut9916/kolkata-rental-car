"use server";

import { symmetricDecrypt } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth/server";
import { db } from "@/lib/db/client";
import { twoFactor, user, verification } from "@/lib/db/schema";
import { recoveryMarkerId } from "./recovery-security";

export type RecoveryCodesState = {
  codes?: string[];
  confirmed?: boolean;
  error?: string;
};

const confirmationSchema = z.literal("on");
const markerExpiry = new Date("2099-12-31T23:59:59.999Z");

async function getVerifiedAdmin() {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session || !["owner", "developer"].includes(session.user.role ?? "") || !session.user.twoFactorEnabled) notFound();

  const [admin] = await db.select().from(user).where(eq(user.id, session.user.id)).limit(1);
  if (!admin || !["owner", "developer"].includes(admin.role) || !admin.twoFactorEnabled) notFound();
  const [factor] = await db
    .select({ backupCodes: twoFactor.backupCodes, verified: twoFactor.verified })
    .from(twoFactor)
    .where(eq(twoFactor.userId, admin.id))
    .limit(1);
  if (!factor || factor.verified !== true) notFound();

  return { admin, factor };
}

async function hasMarker(id: string): Promise<boolean> {
  const [marker] = await db.select({ id: verification.id }).from(verification).where(eq(verification.id, id)).limit(1);
  return Boolean(marker);
}

async function insertMarker(kind: "shown" | "confirmed", userId: string): Promise<boolean> {
  const id = recoveryMarkerId(kind, userId);
  const inserted = await db
    .insert(verification)
    .values({ id, identifier: `admin-backup-codes-${kind}`, value: "completed", expiresAt: markerExpiry })
    .onConflictDoNothing()
    .returning({ id: verification.id });
  return inserted.length > 0;
}

export async function revealRecoveryCodes(
  previousState: RecoveryCodesState,
  formData: FormData,
): Promise<RecoveryCodesState> {
  void previousState;
  void formData;
  const { admin, factor } = await getVerifiedAdmin();
  if (await hasMarker(recoveryMarkerId("shown", admin.id))) {
    return { error: "Recovery codes have already been displayed and cannot be shown again." };
  }
  if (await hasMarker(recoveryMarkerId("confirmed", admin.id))) notFound();

  let parsedCodes: unknown;
  try {
    const decryptedCodes = await symmetricDecrypt({
      key: (await auth.$context).secretConfig,
      data: factor.backupCodes,
    });
    parsedCodes = JSON.parse(decryptedCodes);
  } catch {
    return { error: "Recovery codes could not be prepared. Contact the system administrator." };
  }
  const codes = z.array(z.string().min(1).max(32)).min(1).max(50).safeParse(parsedCodes);
  if (!codes.success) return { error: "Recovery codes could not be prepared. Contact the system administrator." };

  if (!(await insertMarker("shown", admin.id))) {
    return { error: "Recovery codes have already been displayed and cannot be shown again." };
  }
  return { codes: codes.data };
}

export async function confirmRecoveryCodes(
  _previousState: RecoveryCodesState,
  formData: FormData,
): Promise<RecoveryCodesState> {
  const { admin } = await getVerifiedAdmin();
  if (!confirmationSchema.safeParse(formData.get("saved")).success) {
    return { error: "Confirm that you saved the recovery codes before continuing." };
  }
  if (!(await hasMarker(recoveryMarkerId("shown", admin.id)))) notFound();

  const confirmed = await insertMarker("confirmed", admin.id);
  if (!confirmed && !(await hasMarker(recoveryMarkerId("confirmed", admin.id)))) {
    return { error: "Your confirmation could not be saved. Please try again." };
  }
  return { confirmed: true };
}
